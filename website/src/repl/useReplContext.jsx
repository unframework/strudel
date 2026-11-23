/*
Repl.jsx - <short description TODO>
Copyright (C) 2022 Strudel contributors - see <https://codeberg.org/uzu/strudel/src/branch/main/repl/src/App.js>
This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { getPerformanceTimeSeconds, logger, silence } from '@strudel/core';
import { getDrawContext } from '@strudel/draw';
import { transpiler, evaluate } from '@strudel/transpiler';
import {
  getAudioContextCurrentTime,
  renderPatternAudio,
  webaudioOutput,
  resetGlobalEffects,
  resetLoadedSounds,
  initAudioOnFirstClick,
  resetDefaults,
  initAudio,
  getDefaultValue,
} from '@strudel/webaudio';
import { setVersionDefaultsFrom } from './util.mjs';
import { StrudelMirror, defaultSettings } from '@strudel/codemirror';
import { controlWidgets } from '@strudel/linectrl/controls/editor.mjs';
import { deck } from '@strudel/linectrl/controls/rig.mjs';
import { StateEffect } from '@codemirror/state';
import { clearHydra } from '@strudel/hydra';
import { useCallback, useEffect, useRef, useState } from 'react';
import { $settings, parseBoolean, settingsMap, useSettings } from '../settings.mjs';
import {
  setActivePattern,
  setLatestCode,
  createPatternID,
  userPattern,
  getViewingPatternData,
  setViewingPatternData,
  savePatternCode,
  initializeViewingPattern,
  loadAllPatterns,
  getPatternIDFromURL,
  syncPatternURL,
} from '../user_pattern_utils.mjs';
import { superdirtOutput } from '@strudel/osc/superdirtoutput';
import { DEFAULT_OSC_URL, setOscUrl } from '@strudel/osc';
import { publishVisEval, setVisSourceFeed, setVisTarget, withVisTrigger } from '@strudel/osc/vis.mjs';
import { DEFAULT_VIS_TARGET, parseVisTarget } from '@strudel/osc/vis-protocol.mjs';
import { audioEngineTargets } from '../settings.mjs';
import { useStore } from '@nanostores/react';
import { prebake } from './prebake.mjs';
import { withOrbitTracking } from './orbitUsage.mjs';
import { getRandomTune, getCodeFromURL, loadModules, shareCode } from './util.mjs';
import './Repl.css';
import { setInterval, clearInterval } from 'worker-timers';
import { getMetadata } from '../metadata_parser';
import { debugAudiograph } from './audiograph';
import useWakeLock from '../useWakeLock.mjs';

const { latestCode, maxPolyphony, audioDeviceName, multiChannelOrbits } = settingsMap.get();
let modulesLoading, presets, drawContext, clearCanvas, audioReady;

if (typeof window !== 'undefined') {
  audioReady = initAudioOnFirstClick({
    maxPolyphony,
    audioDeviceName,
    multiChannelOrbits: parseBoolean(multiChannelOrbits),
  });
  $settings.subscribe(({ isCustomOscUrlEnabled, customOscUrl }) =>
    setOscUrl((isCustomOscUrlEnabled && customOscUrl.trim()) || DEFAULT_OSC_URL),
  );
  $settings.subscribe(({ isCustomVisTargetEnabled, customVisTarget, isVisSourceFeedEnabled }) => {
    try {
      setVisTarget(parseVisTarget((isCustomVisTargetEnabled && customVisTarget.trim()) || DEFAULT_VIS_TARGET));
    } catch (err) {
      logger(err.message, 'error');
    }
    setVisSourceFeed(isVisSourceFeedEnabled);
  });
  modulesLoading = loadModules();
  presets = prebake();
  drawContext = getDrawContext();
  clearCanvas = () => drawContext.clearRect(0, 0, drawContext.canvas.height, drawContext.canvas.width);
}

async function getModule(name) {
  if (!modulesLoading) {
    return;
  }
  const modules = await modulesLoading;
  return modules.find((m) => m.packageName === name);
}

const initialCode = `// LOADING`;

export function useReplContext() {
  const { isSyncEnabled, audioEngineTarget, prebakeScript, includePrebakeScriptInShare } = useSettings();
  const shouldUseWebaudio = audioEngineTarget !== audioEngineTargets.osc;
  const defaultOutput = shouldUseWebaudio ? webaudioOutput : superdirtOutput;
  const getTime = shouldUseWebaudio ? getAudioContextCurrentTime : getPerformanceTimeSeconds;
  const init = useCallback(() => {
    setActivePattern(getViewingPatternData().id);
    const drawTime = [-2, 2];
    const drawContext = getDrawContext();
    const editor = new StrudelMirror({
      sync: isSyncEnabled,
      defaultOutput,
      getTime,
      setInterval,
      clearInterval,
      transpiler,
      autodraw: false,
      root: containerRef.current,
      initialCode,
      pattern: silence,
      drawTime,
      drawContext,
      prebake: async () => {
        await Promise.all([modulesLoading, presets]);
        if (prebakeScript) {
          return evaluate(prebakeScript, { addReturn: false });
        }
      },
      onUpdateState: (state) => {
        setReplState({ ...state });
      },
      onToggle: (playing) => {
        if (!playing) {
          clearHydra();
        }
      },
      beforeEval: () => {
        deck.beginEvaluation();
        return audioReady;
      },
      editPattern: (pattern) =>
        withOrbitTracking(withVisTrigger(pattern), shouldUseWebaudio ? getDefaultValue('orbit') : 0),
      afterEval: (all) => {
        deck.commitEvaluation();
        const { code, meta } = all;
        //post to iframe parent (like Udels) if it exists...
        window.parent?.postMessage(code);

        // Get the full buffer content from the editor instead of just the evaluated block
        const fullBufferCode = editorRef.current?.code || code;
        setLatestCode(fullBufferCode);
        publishVisEval(
          fullBufferCode,
          meta?.miniLocations ?? [],
          meta?.widgets ?? [],
          editorRef.current.repl.scheduler,
        );
        setDocumentTitle(fullBufferCode);
        setVersionDefaultsFrom(fullBufferCode);

        const patternId = savePatternCode(fullBufferCode);
        setActivePattern(patternId);
      },
      bgFill: false,
    });
    editor.editor.dispatch({ effects: StateEffect.appendConfig.of(controlWidgets) });
    window.strudelMirror = editor;
    window.debugAudiograph = debugAudiograph;

    editorRef.current = editor;

    // init settings
    (async () => {
      await loadAllPatterns();

      const patternIDFromURL = getPatternIDFromURL();
      const patternFromURL = userPattern.getPatternData(patternIDFromURL);
      if (patternIDFromURL && !patternFromURL) {
        logger(`Pattern "${patternIDFromURL}" was not found.`, 'warning');
      }
      const codeFromURL = patternFromURL ? null : await getCodeFromURL();
      let code, msg;
      if (patternFromURL) {
        code = patternFromURL.code;
        msg = `I have loaded pattern "${patternFromURL.id}" from the URL.`;
        setViewingPatternData(patternFromURL);
      } else if (codeFromURL) {
        code = codeFromURL;
        msg = `I have loaded the code from the URL.`;
      } else if (latestCode) {
        code = latestCode;
        msg = `Your last session has been loaded!`;
      } else {
        /* const { code: randomTune, name } = await getRandomTune();
        code = randomTune; */
        code = '$: s("[bd <hh oh>]*2").bank("tr909").dec(.4)';
        msg = `Default code has been loaded`;
      }
      editor.setCode(code);
      setDocumentTitle(code);
      if (!patternFromURL) {
        initializeViewingPattern(code);
      }
      syncPatternURL();
      window.addEventListener('popstate', () => {
        const patternData = userPattern.getPatternData(getPatternIDFromURL());
        if (patternData && patternData.id !== getViewingPatternData().id) {
          setViewingPatternData(patternData);
          editor.setCode(patternData.code);
          setDocumentTitle(patternData.code);
        }
      });
      logger(`Welcome to Strudel! ${msg} Press play or hit ctrl+enter to run it!`, 'highlight');
    })();
  }, []);

  const [replState, setReplState] = useState({});
  const { started, isDirty, error, activeCode, pending } = replState;
  const editorRef = useRef();
  const containerRef = useRef();
  useWakeLock(started);

  // this can be simplified once SettingsTab has been refactored to change codemirrorSettings directly!
  // this will be the case when the main repl is being replaced
  const _settings = useStore(settingsMap, { keys: Object.keys(defaultSettings) });
  useEffect(() => {
    let editorSettings = {};
    Object.keys(defaultSettings).forEach((key) => {
      // Don't use hasOwnProperty - nanostore uses proxies so values may not be own properties
      editorSettings[key] = _settings[key];
    });
    editorRef.current?.updateSettings(editorSettings);
  }, [_settings]);

  //
  // UI Actions
  //

  const setDocumentTitle = (code) => {
    const meta = getMetadata(code);
    document.title = (meta.title ? `${meta.title} - ` : '') + 'Strudel REPL';
  };

  const handleTogglePlay = async () => {
    editorRef.current?.toggle();
  };

  const resetEditor = async () => {
    (await getModule('@strudel/tonal'))?.resetVoicings();
    resetDefaults();
    resetGlobalEffects();
    clearCanvas();
    clearHydra();
    resetLoadedSounds();
    editorRef.current.repl.setCps(0.5);
    await prebake(); // declare default samples
  };

  const handleUpdate = async (patternData, reset = false) => {
    setViewingPatternData(patternData);
    editorRef.current.setCode(patternData.code);
    if (reset) {
      await resetEditor();
      handleEvaluate();
    }
  };

  const handleEvaluate = () => {
    editorRef.current.evaluate();
  };

  const handleExport = async (begin, end, sampleRate, maxPolyphony, multiChannelOrbits, downloadName = undefined) => {
    await editorRef.current.evaluate(false);
    editorRef.current.repl.scheduler.stop();
    await renderPatternAudio(
      editorRef.current.repl.state.pattern,
      editorRef.current.repl.scheduler.cps,
      begin,
      end,
      sampleRate,
      maxPolyphony,
      multiChannelOrbits,
      downloadName,
    ).finally(async () => {
      const { latestCode, maxPolyphony, audioDeviceName, multiChannelOrbits } = settingsMap.get();
      await initAudio({
        latestCode,
        maxPolyphony,
        audioDeviceName,
        multiChannelOrbits,
      });
      editorRef.current.repl.scheduler.stop();
    });
  };
  const handleShuffle = async () => {
    const patternData = await getRandomTune();
    const code = patternData.code;
    logger(`[repl] ✨ loading random tune "${patternData.id}"`);
    setActivePattern(patternData.id);
    setViewingPatternData(patternData);
    await resetEditor();
    editorRef.current.setCode(code);
    editorRef.current.repl.evaluate(code);
  };

  const handleShare = async () => {
    let code = replState.code;
    if (includePrebakeScriptInShare) {
      code = prebakeScript + '\n' + code;
    }
    shareCode(code);
  };
  const context = {
    started,
    pending,
    isDirty,
    activeCode,
    handleTogglePlay,
    handleUpdate,
    handleShuffle,
    handleShare,
    handleEvaluate,
    handleExport,
    init,
    error,
    editorRef,
    containerRef,
  };
  return context;
}

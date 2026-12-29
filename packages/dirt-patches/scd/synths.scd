var osc = (thisProcess.nowExecutingPath.dirname +/+ "oscillators.scd").load;
var phasor = osc[\phasor], sawWave = osc[\sawWave], pulseWave = osc[\pulseWave], fm = osc[\fm];
var oscillators = osc[\waves], fmWaves = osc[\fmWaves];
var aliases = (sin: \sine, saw: \sawtooth, sqr: \square, tri: \triangle);
var noises = (
	white: { WhiteNoise.ar },
	pink: { PinkNoise.ar },
	brown: { OnePole.ar(WhiteNoise.ar, 1 / 1.02) },
	crackle: { Dust2.ar(\density.kr(0.03) * 0.01 * SampleRate.ir) }
);
var synthNames = (oscillators.keys.asArray ++ aliases.keys.asArray ++ noises.keys.asArray ++ [\pulse, \supersaw]).asSet;
var filterModels = ['12db', 'ladder', '24db'];
var maxVoices = 16;
var smoothing = 0.02;

var defaultUnison = 5;
var supersawName = { |voices| "strudel_supersaw%".format(voices).asSymbol };
var adsr = { |attack, decay, sustain, release, defaults|
	if([attack, decay, sustain, release].every(_.isNil)) {
		defaults
	} {
		[
			(attack ? 0).max(0.001),
			(decay ? 0).max(0.001),
			(sustain ?? { if(decay.isNil) { 1 } { 0.001 } }).min(1),
			(release ? 0).max(0.01)
		]
	}
};

var gate = { |holdTime| EnvGen.kr(Env([1, 1, 0], [holdTime, 0])) };
var envelope = { |start, peak, sustain, times, curve| Env([start, peak, sustain, start], times, curve, 2) };

var pitched = { |freq|
	var held = gate.(\holdTime.kr(1));
	var pitchEnv = EnvGen.kr(envelope.(\pitchStart.kr(0), \pitchPeak.kr(0), \pitchSustain.kr(0),
		[\pitchAttack.kr(0.2), \pitchDecay.kr(0.001), \pitchRelease.kr(0.001)], \lin), held);
	var vibrato = SinOsc.kr(\vib.kr(0, smoothing)) * \vibmod.kr(0.5, smoothing);
	var fmTimes = [\fmAttack.kr(0.001), \fmDecay.kr(0.001), \fmRelease.kr(0.01)];
	var fmSustain = \fmSustain.kr(1);
	var fmLin = EnvGen.kr(envelope.(0, 1, fmSustain, fmTimes, \lin), held);
	var fmExp = EnvGen.kr(envelope.(0.001, 1, fmSustain.max(0.001), fmTimes, \exp), held);
	var fmEnv = 1 + ((fmLin + ((fmExp - fmLin) * \fmExp.kr(1)) - 1) * \fmEnvOn.kr(0));
	fm.(freq, \fmi.kr(0, smoothing), \fmh.kr(1, smoothing), \fmWave.kr(0), fmEnv) * (pitchEnv + vibrato).midiratio
};

// envelope in ratios of a live cutoff, as EnvGen only reads levels at segment starts
var cutoff = {
	var shape = EnvGen.kr(envelope.(\fStart.kr(1), \fPeak.kr(1), \fSustain.kr(1),
		[\fAttack.kr(0.005), \fDecay.kr(0.14), \fRelease.kr(0.1)], \exp), gate.(\holdTime.kr(1)));
	(shape * \cutoff.kr(440, smoothing)).clip(10, (SampleRate.ir * 0.45).min(20000))
};

var supersaw = { |voices, numChannels|
	{ |out, freq = 440, pan = 0|
		var spread = \spread.kr(0.6, smoothing), detune = \detune.kr(0.18, smoothing);
		var spreading = (voices > 1).binaryValue;
		var step = detune / (voices - 1).max(1);
		var center = detune * 0.5 * spreading;
		var width = spread.clip(0, 1) * spreading;
		var carrier = pitched.(freq).max(0);
		var saws = voices.collect { |i|
			var voiceFreq = carrier * ((i * step) - center).midiratio;
			sawWave.((phasor.(voiceFreq) + Rand(0, 1)).frac, voiceFreq)
		};
		var sides = [saws[0, 2..], saws[1, 3..]].reject(_.isEmpty);
		var sig = sides.collect { |side, i| Pan2.ar(side.sum, width * [1, -1][i]) }.sum;
		Out.ar(out, DirtPan.ar(sig * (0.3 / voices.sqrt), numChannels, pan))
	}
};

var addSynthDefs = { |numChannels|
	oscillators.keysValuesDo { |name, oscillator|
		var def = { |out, freq = 440, pan = 0|
			var sig = oscillator.(pitched.(freq)), noise = \noise.kr(0, smoothing);
			sig = (sig * (2 - (2 * noise)).min(1)) + (PinkNoise.ar * (2 * noise).min(1));
			Out.ar(out, DirtPan.ar(sig * 0.3, numChannels, pan))
		};
		SynthDef(name, def).add;
		aliases.keysValuesDo { |alias, target| if(target == name) { SynthDef(alias, def).add } };
	};

	noises.keysValuesDo { |name, noise|
		SynthDef(name, { |out, pan = 0|
			Out.ar(out, DirtPan.ar(noise.() * 0.3, numChannels, pan))
		}).add;
	};

	SynthDef(\pulse, { |out, freq = 440, pan = 0|
		var pw = \pw.kr(0.5, smoothing), pwrate = \pwrate.kr(1, smoothing), pwsweep = \pwsweep.kr(0, smoothing);
		var width = pw + (LFTri.kr(pwrate) * pwsweep * 0.5);
		var sig = pulseWave.(pitched.(freq).max(0), (1 - width.clip(-0.99, 0.99)) / 2);
		Out.ar(out, DirtPan.ar(LeakDC.ar(sig) * 0.3, numChannels, pan))
	}).add;

	(1..maxVoices).do { |voices| SynthDef(supersawName.(voices), supersaw.(voices, numChannels)).add };
	SynthDef(\supersaw, supersaw.(defaultUnison, numChannels)).add;

	SynthDef(\strudel_adsr, { |out, holdTime = 1, envAttack = 0.001, envDecay = 0.05, envSustain = 0.6, envRelease = 0.01|
		var env = EnvGen.ar(envelope.(0, 1, envSustain, [envAttack, envDecay, envRelease], \lin), gate.(holdTime));
		ReplaceOut.ar(out, In.ar(out, numChannels) * env)
	}).add;

	[
		[\lpf, { |sig, freq, rq| RLPF.ar(sig, freq, rq) }],
		[\hpf, { |sig, freq, rq| RHPF.ar(sig, freq, rq) }],
		[\bpf, { |sig, freq, rq| BPF.ar(sig, freq, rq) }]
	].do { |pair|
		var kind = pair[0], filter = pair[1];
		SynthDef("strudel_%_12db".format(kind), { |out|
			ReplaceOut.ar(out, filter.(In.ar(out, numChannels), cutoff.(), \rq.kr(1, smoothing)))
		}).add;
		SynthDef("strudel_%_24db".format(kind), { |out|
			var freq = cutoff.(), rq = \rq.kr(1, smoothing);
			ReplaceOut.ar(out, filter.(filter.(In.ar(out, numChannels), freq, rq), freq, rq))
		}).add;
	};

	SynthDef(\strudel_lpf_ladder, { |out, drive = 0.69|
		var gain = drive.exp.clip(0.1, 2000), k = \k.kr(0.13, smoothing);
		var sig = MoogFF.ar((In.ar(out, numChannels) * gain).tanh, cutoff.(), k.min(3.95));
		ReplaceOut.ar(out, sig / gain * (1 + k).min(1.75))
	}).add;
};

var touchControls = (lpf: [\cutoff, \resonance], hpf: [\hcutoff, \hresonance], bpf: [\bandf, \bandq]);

var sendNode = { |instrument, args|
	var node = ~server.nextNodeID;
	~server.sendMsg(\s_new, instrument, node, 1, ~synthGroup, *args.asOSCArgArray);
	node
};

var qArgs = { |kind, model, q|
	switch(model,
		'ladder', { [k: ((q ? 1) * 0.13).min(8)] },
		{ [rq: if(kind == \bpf) { 1 / (q ? 1).max(0.01) } { 10 ** ((q ? 1).neg / 20) }] }
	)
};

var filterArgs = { |kind, freq, q, attack, decay, sustain, release, env, noteDuration|
	var model = ~ftype ? 0;
	var enveloped = [attack, decay, sustain, release, env].any(_.notNil);
	var times = adsr.(attack, decay, sustain, release, [0.005, 0.14, 0, 0.1]);
	var depth = (env ? 1).abs;
	var anchor = ~fanchor ? 0;
	var start = 1, peak = 1;

	if(model.isNumber) { model = filterModels.wrapAt(model.floor) };
	if(kind != \lpf and: { model == 'ladder' }) { model = '12db' };

	if(enveloped) {
		start = 2 ** (depth * anchor).neg;
		peak = 2 ** (depth - (depth * anchor));
		if((env ? 1) < 0) { #start, peak = [peak, start] };
	};

	(
		model: model,
		instrument: "strudel_%_%".format(kind, model).asSymbol,
		args: [
			out: ~out, holdTime: noteDuration, cutoff: freq,
			fStart: start, fPeak: peak, fSustain: start + (times[2] * (peak - start)),
			fAttack: times[0], fDecay: times[1], fRelease: times[3],
			drive: ~drive ? 0.69
		] ++ qArgs.(kind, model, q)
	)
};

var prepare = {
	~strudelPrepared ?? {
		~strudelPrepared = true;
		~envSustain = ~sustain;
		~sustain = nil;
		~olpf = ~olpf ? ~olp;
		~ohpf = ~ohpf ? ~ohp;
		// clip already scales delta
		if(~legato.isNil and: { ~clip.notNil or: { ~release.notNil } }) { ~legato = 1 };
		~gain = ~gain.max(0) ** 0.25;
		if((~delay ? 0) > 0) {
			~delaytime = ~delaytime ?? { (~delaysync ? (3/16)) / ~cps };
			~delayfeedback = (~delayfeedback ? 0.5).clip(0, 0.98);
		};
		if(synthNames.includes(~s) and: { ~note.isNil and: { ~midinote.isNumber.not and: { ~freq.isNumber.not } } }) {
			~midinote = 36
		};
	};
	nil
};

var finish = {
	var synth = synthNames.includes(~s);
	var hold = ~sustain;
	var noteDuration = ~delta.value * (~legato ? 1);
	var amp = adsr.(~attack, ~decay, ~envSustain, ~release, if(synth) { [0.001, 0.05, 0.6, 0.01] });
	var fmEnv = adsr.(~fmattack, ~fmdecay, ~fmsustain, ~fmrelease);

	~strudelTouch = ~touchid !? { () };

	amp !? {
		var tail = hold + amp[3] + 0.01;
		~strudelAmp = [
			out: ~out, holdTime: hold,
			envAttack: amp[0], envDecay: amp[1], envSustain: amp[2], envRelease: amp[3]
		];
		~sustain = if(~buffer.notNil) { tail.min(~unitDuration.value * ~length / ~speed.abs.max(0.001)) } { tail };
	};

	~strudelFilters = (
		lpf: ~cutoff !? { |freq| filterArgs.(\lpf, freq, ~resonance, ~lpattack, ~lpdecay, ~lpsustain, ~lprelease, ~lpenv, noteDuration) },
		hpf: ~hcutoff !? { |freq| filterArgs.(\hpf, freq, ~hresonance, ~hpattack, ~hpdecay, ~hpsustain, ~hprelease, ~hpenv, noteDuration) },
		bpf: ~bandf !? { |freq| filterArgs.(\bpf, freq, ~bandq, ~bpattack, ~bpdecay, ~bpsustain, ~bprelease, ~bpenv, noteDuration) }
	);

	if(synth) {
		~holdTime = hold;

		if([~pattack, ~pdecay, ~psustain, ~prelease, ~penv].any(_.notNil)) {
			var semitones = ~penv ? 1;
			var times = adsr.(~pattack, ~pdecay, ~psustain, ~prelease, [0.2, 0.001, 1, 0.001]);
			var anchor = ~panchor ? times[2];
			~pitchStart = semitones.neg * anchor;
			~pitchPeak = semitones - (semitones * anchor);
			~pitchSustain = ~pitchStart + (times[2] * (~pitchPeak - ~pitchStart));
			~pitchAttack = times[0];
			~pitchDecay = times[1];
			~pitchRelease = times[3];
		};

		~fmWave = fmWaves.indexOf(~fmwave ? \sine) ? 0;
		fmEnv !? {
			~fmEnvOn = 1;
			~fmExp = if((~fmenv ? \exp) == \exp) { 1 } { 0 };
			~fmAttack = fmEnv[0];
			~fmDecay = fmEnv[1];
			~fmSustain = fmEnv[2];
			~fmRelease = fmEnv[3];
		};

		if(~s == \pulse and: { ~pwsweep.isNil }) { ~pwsweep = if(~pwrate.notNil) { 0.3 } { 0 } };
		if(~s == \supersaw) {
			~detune = ~detune ?? { if(~n.isNumber) { ~n } { 0.18 } };
			~instrument = supersawName.((~unison ? defaultUnison).round.clip(1, maxVoices).asInteger);
		};
	};
	nil
};

{ |dirt|
	addSynthDefs.(dirt.numChannels);

	dirt.addModule('envelope', { |event| event.sendSynth(\strudel_adsr, ~strudelAmp) }, { ~strudelAmp.notNil });
	[\lpf, \hpf, \bpf].do { |kind|
		dirt.addModule(kind,
			{
				var filter = ~strudelFilters[kind];
				var node = sendNode.(filter.instrument, filter.args);
				~strudelTouch !? { |touch|
					var freq, q;
					#freq, q = touchControls[kind];
					touch[freq] = { |value| [node, [cutoff: value]] };
					touch[q] = { |value| [node, qArgs.(kind, filter.model, value)] };
				};
			},
			{ ~strudelFilters[kind].notNil }
		);
	};

	dirt.orbits.do { |orbit| orbit.set(\diversion, prepare, \play, finish) };
}

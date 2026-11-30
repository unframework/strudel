var smoothing = 0.02;
var touches = IdentityDictionary.new;
var instrumentControls = [\fmi, \fmh, \vib, \vibmod, \pw, \pwrate, \pwsweep, \detune, \spread, \noise];

// dirt_gate's law, applied by strudel_level since dirt_gate's gain is fixed at creation
var gateLevel = { |gain, overgain| (gain.min(2) + overgain) ** 4 };

// event controls that reach orbit effects renamed or converted
var orbitParams = (
	delay: { |value| [\delayAmp, value] },
	delayfeedback: { |value| [\delayfeedback, value.clip(0, 0.98)] },
	delaysync: { |value, cps| [\delaytime, value / cps] }
);

// GlobalDirtEffect only sends params that differ from its state, so retouches update it too
var orbitRetoucher = { |orbit, cps|
	{ |control, value|
		var param, paramValue;
		#param, paramValue = orbitParams[control].(value, cps) ?? { [control, value] };
		orbit.globalEffects.detect { |effect| effect.paramNames.includes(param) } !? { |effect|
			var args = [param, paramValue] ++ if(effect.paramNames.includes(\delta)) { [delta: smoothing] } { [] };
			args.pairsDo { |key, v| effect.state[key] = v };
			[effect.synth.nodeID, args]
		}
	}
};

var sweep = {
	var now = thisThread.seconds;
	touches.keys.do { |touchid| if(now > touches[touchid].until) { touches.removeAt(touchid) } };
};

var retouch = { |server, touch, changes|
	var latency = touch.onset - thisThread.seconds;
	var msgs = changes.clump(2).collect { |pair|
		touch.retouchers[pair[0]] !? { |f| f.(pair[1]) } ?? { touch[\retouchOrbit].(*pair) }
	}.reject(_.isNil);
	if(msgs.notEmpty) {
		server.sendBundle(if(latency > 0) { latency }, ['/error', -1], *msgs.collect { |m| [\n_set, m[0]] ++ m[1] })
	};
};

{ |dirt|
	SynthDef(\strudel_level, { |out|
		ReplaceOut.ar(out, In.ar(out, dirt.numChannels) * K2A.ar(\level.kr(1, smoothing)))
	}).add;

	dirt.addModule(\aftertouch, { |event|
		var node = ~server.nextNodeID, group = ~synthGroup, overgain = ~overgain;
		var onset = thisThread.seconds + ~latency;

		~server.sendMsg(\s_new, \strudel_level, node, 1, ~synthGroup, *[out: ~out, level: gateLevel.(~gain, overgain)].asOSCArgArray);
		~gain = 1;
		~overgain = 0;
		~strudelTouch[\gain] = { |value| [node, [level: gateLevel.(value.max(0) ** 0.25, overgain)]] };
		instrumentControls.do { |control| ~strudelTouch[control] = { |value| [group, [control, value]] } };

		sweep.();
		touches[~touchid] = (
			onset: onset,
			until: onset + ~sustain + ~fadeTime,
			retouchers: ~strudelTouch,
			retouchOrbit: orbitRetoucher.(event.orbit, ~cps)
		);
	}, { ~strudelTouch.notNil });

	OSCdef(\strudelTouch, { |msg|
		sweep.();
		touches[msg[1]] !? { |touch| retouch.(dirt.server, touch, msg.drop(2)) };
	}, "/dirt/touch", recvPort: dirt.port);
}

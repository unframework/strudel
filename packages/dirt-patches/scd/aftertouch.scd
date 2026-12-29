var instrumentControls = [\fmi, \fmh, \vib, \vibmod, \pw, \pwrate, \pwsweep, \detune, \spread, \noise];

{ |dirt, touches|
	var gateLevel = touches[\gateLevel];

	SynthDef(\strudel_level, { |out|
		ReplaceOut.ar(out, In.ar(out, dirt.numChannels) * K2A.ar(\level.kr(1, touches[\smoothing])))
	}).add;

	dirt.addModule(\aftertouch, { |event|
		var node = ~server.nextNodeID, group = ~synthGroup, overgain = ~overgain;

		~server.sendMsg(\s_new, \strudel_level, node, 1, ~synthGroup, *[out: ~out, level: gateLevel.(~gain, overgain)].asOSCArgArray);
		~gain = 1;
		~overgain = 0;
		~strudelTouch[\gain] = { |value| [node, [level: gateLevel.(value.max(0) ** 0.25, overgain)]] };
		instrumentControls.do { |control| ~strudelTouch[control] = { |value| [group, [control, value]] } };

		touches[\register].(event.orbit, ~sustain + ~fadeTime, ~strudelTouch);
	}, { ~strudelTouch.notNil });

	touches[\listen].(dirt);
}

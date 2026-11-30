var smoothing = 0.02;
var touches = IdentityDictionary.new;

// dirt_gate's law, applied by strudel_level since dirt_gate's gain is fixed at creation
var gateLevel = { |gain, overgain| (gain.min(2) + overgain) ** 4 };

var sweep = {
	var now = thisThread.seconds;
	touches.keys.do { |touchid| if(now > touches[touchid].until) { touches.removeAt(touchid) } };
};

var retouch = { |server, touch, changes|
	var latency = touch.onset - thisThread.seconds;
	var msgs = changes.clump(2).collect { |pair| touch.retouchers[pair[0]] !? { |f| f.(pair[1]) } }.reject(_.isNil);
	if(msgs.notEmpty) {
		server.sendBundle(if(latency > 0) { latency }, ['/error', -1], *msgs.collect { |m| [\n_set, m[0]] ++ m[1] })
	};
};

{ |dirt|
	SynthDef(\strudel_level, { |out|
		ReplaceOut.ar(out, In.ar(out, dirt.numChannels) * K2A.ar(\level.kr(1, smoothing)))
	}).add;

	dirt.addModule(\aftertouch, {
		var node = ~server.nextNodeID, overgain = ~overgain;
		var onset = thisThread.seconds + ~latency;

		~server.sendMsg(\s_new, \strudel_level, node, 1, ~synthGroup, *[out: ~out, level: gateLevel.(~gain, overgain)].asOSCArgArray);
		~gain = 1;
		~overgain = 0;
		~strudelTouch[\gain] = { |value| [node, [level: gateLevel.(value.max(0) ** 0.25, overgain)]] };

		sweep.();
		touches[~touchid] = (onset: onset, until: onset + ~sustain + ~fadeTime, retouchers: ~strudelTouch);
	}, { ~strudelTouch.notNil });

	OSCdef(\strudelTouch, { |msg|
		sweep.();
		touches[msg[1]] !? { |touch| retouch.(dirt.server, touch, msg.drop(2)) };
	}, "/dirt/touch", recvPort: dirt.port);
}

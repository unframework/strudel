var smoothing = 0.02;
var table = IdentityDictionary.new;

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
	table.keys.do { |touchid| if(now > table[touchid].until) { table.removeAt(touchid) } };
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

(
	smoothing: smoothing,

	// dirt_gate's law, for nodes that take over the gain dirt_gate fixes at creation
	gateLevel: { |gain, overgain| (gain.min(2) + overgain) ** 4 },

	// called from within the playing event, touching until `duration` after its onset
	register: { |orbit, duration, retouchers|
		var onset = thisThread.seconds + ~latency;
		sweep.();
		table[~touchid] = (
			onset: onset,
			until: onset + duration,
			retouchers: retouchers,
			retouchOrbit: orbitRetoucher.(orbit, ~cps)
		);
	},

	listen: { |dirt|
		OSCdef(\strudelTouch, { |msg|
			sweep.();
			table[msg[1]] !? { |touch| retouch.(dirt.server, touch, msg.drop(2)) };
		}, "/dirt/touch", recvPort: dirt.port);
	}
)

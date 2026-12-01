var dir = thisProcess.nowExecutingPath.dirname;
var touches = (dir +/+ "touches.scd").load;

{ |dirt|
	["synths", "corpus", "drone", "grit", "ofilters", "daverb", "tremolo", "duck", "aftertouch"].do { |name| (dir +/+ name ++ ".scd").load.(dirt, touches) };
}

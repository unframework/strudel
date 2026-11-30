var dir = thisProcess.nowExecutingPath.dirname;

{ |dirt|
	["synths", "corpus", "drone", "grit", "ofilters", "daverb", "tremolo", "duck", "aftertouch"].do { |name| (dir +/+ name ++ ".scd").load.(dirt) };
}

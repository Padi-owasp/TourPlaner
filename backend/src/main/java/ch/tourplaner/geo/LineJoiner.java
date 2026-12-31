package ch.tourplaner.geo;

import java.util.Collection;
import java.util.List;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.operation.linemerge.LineMerger;
import org.locationtech.jts.operation.union.UnaryUnionOp;

/** Joins pieces of a line network into as few lines as possible. */
public final class LineJoiner {

    private LineJoiner() {
    }

    /**
     * Cuts the lines at junctions and joins them where exactly two share an end.
     *
     * @param lines the pieces, in any order and direction
     * @return the joined lines; empty if there are no pieces
     */
    public static List<LineString> join(List<LineString> lines) {
        if (lines.isEmpty()) {
            return List.of();
        }
        // Noding splits lines where another line starts in their middle, so junctions stay line ends
        // and survive a later simplification.
        LineMerger merger = new LineMerger();
        merger.add(UnaryUnionOp.union(lines));
        @SuppressWarnings("unchecked")
        Collection<LineString> merged = merger.getMergedLineStrings();
        return List.copyOf(merged);
    }
}

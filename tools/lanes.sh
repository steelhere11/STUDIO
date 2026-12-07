#!/bin/bash
# Render several films' frames in lanes that share the work (round 4b). Each job is "project/film format frames"; a
# job is cut in chunks of 48 frames and a lane claims a chunk by making its lock directory (atomic), renders the
# chunk's missing frames, then claims the next. Run it N times side by side (software GL: one lane per core):
#   tools/lanes.sh "hashmrk/escritorio 16:9 408" "hashmrk/escritorio 21:9 408" &   (once per lane, same arguments)
# Frames that exist are skipped, so a killed lane resumes: clear out/.lanes first (it only holds the claims).
# Give a backgrounded lane a long time limit: a shell's default one stops it mid-chunk.
cd "$(dirname "$0")/.."
L=out/.lanes; mkdir -p "$L"
for job in "$@"; do
  set -- $job
  film=$1; fmt=$2; n=$3; dir=out/$film/${fmt/:/x}/frames; key=${film//\//-}-${fmt/:/x}
  mkdir -p "$dir"
  for ((a=0; a<n; a+=48)); do
    b=$((a+47)); [ $b -ge $n ] && b=$((n-1))
    mkdir "$L/$key-$a" 2>/dev/null || continue
    first=-1
    for ((i=a; i<=b; i++)); do f=$(printf "%s/%05d.png" "$dir" $i); if [ ! -s "$f" ]; then first=$i; break; fi; done
    [ $first -lt 0 ] && continue
    echo "=== $film $fmt $first-$b $(date +%H:%M:%S)"
    npm run -s render -- --film "$film" --format "$fmt" --from $first --to $b 2>&1 | tail -1
  done
done
echo "=== lane done $(date +%H:%M:%S)"

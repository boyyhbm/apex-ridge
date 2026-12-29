set -eu
ffmpeg -loglevel error -framerate 10 -i "$T/frames/%03d.png" -frames:v "${FRAMES:-54}" -c:v libx264 -threads 2 -pix_fmt yuv420p -crf 15 -movflags +faststart -y "$T/lab/orbit.mp4"

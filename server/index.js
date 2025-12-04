const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 4000;

// Enable CORS
app.use(cors());

// Video file extensions to scan
const VIDEO_EXTENSIONS = ['.mp4', '.m4v', '.mov', '.webm', '.mkv'];

// Get MIME type based on file extension
function getMimeType(filename) {
  const ext = path.extname(filename).toLowerCase();
  const mimeTypes = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska'
  };
  return mimeTypes[ext] || 'video/mp4';
}

// Scan videos directory for video files
function scanVideos() {
  const videosDir = path.join(__dirname, 'videos');
  const subtitlesDir = path.join(__dirname, 'subtitles');
  
  if (!fs.existsSync(videosDir)) {
    fs.mkdirSync(videosDir, { recursive: true });
    return [];
  }

  const files = fs.readdirSync(videosDir);
  const videoFiles = files.filter(file => {
    const ext = path.extname(file).toLowerCase();
    return VIDEO_EXTENSIONS.includes(ext);
  });

  return videoFiles.map((filename, index) => {
    const title = path.parse(filename).name;
    const subtitleFile = path.join(subtitlesDir, `${title}.vtt`);
    const hasSubtitle = fs.existsSync(subtitleFile);

    return {
      id: index,
      filename: filename,
      title: title,
      url: `/video/${filename}`,
      subtitle: hasSubtitle ? `/subtitles/${title}.vtt` : null
    };
  });
}

// API endpoint to list videos
app.get('/api/videos', (req, res) => {
  try {
    const videos = scanVideos();
    res.json(videos);
  } catch (error) {
    console.error('Error scanning videos:', error);
    res.status(500).json({ error: 'Failed to scan videos' });
  }
});

// Stream video with Range support
app.get('/video/:filename', (req, res) => {
  const filename = req.params.filename;
  const videoPath = path.join(__dirname, 'videos', filename);

  // Security: prevent directory traversal
  if (!fs.existsSync(videoPath) || !videoPath.startsWith(path.join(__dirname, 'videos'))) {
    return res.status(404).send('Video not found');
  }

  const stat = fs.statSync(videoPath);
  const fileSize = stat.size;
  const mimeType = getMimeType(filename);

  // Always set Accept-Ranges header
  res.setHeader('Accept-Ranges', 'bytes');

  // Parse Range header
  const range = req.headers.range;

  if (range) {
    // Extract start and end from Range header
    const parts = range.replace(/bytes=/, '').split('-');
    let start = parseInt(parts[0], 10);
    let end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    // Validate range
    if (isNaN(start)) start = 0;
    if (isNaN(end)) end = fileSize - 1;
    if (start >= fileSize || end >= fileSize) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
      return res.end();
    }

    // Ensure start is less than end
    if (start > end) {
      start = end;
    }

    const chunksize = (end - start) + 1;
    const file = fs.createReadStream(videoPath, { start, end });
    
    const head = {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': mimeType,
      'Cache-Control': 'no-cache',
    };
    
    res.writeHead(206, head);
    file.pipe(res);
  } else {
    // No Range header, send entire file with proper headers
    const head = {
      'Content-Length': fileSize,
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
    };
    res.writeHead(200, head);
    fs.createReadStream(videoPath).pipe(res);
  }
});

// Serve subtitles
app.use('/subtitles', express.static(path.join(__dirname, 'subtitles')));

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Videos directory: ${path.join(__dirname, 'videos')}`);
  console.log(`Subtitles directory: ${path.join(__dirname, 'subtitles')}`);
});


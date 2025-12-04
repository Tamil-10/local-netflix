import React, { useState, useEffect } from 'react';
import VideoPlayer from './VideoPlayer';

const API_URL = 'http://localhost:4000/api/videos';

function App() {
  const [videos, setVideos] = useState([]);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchVideos();
  }, []);

  const fetchVideos = async () => {
    try {
      setLoading(true);
      const response = await fetch(API_URL);
      if (!response.ok) throw new Error('Failed to fetch videos');
      const data = await response.json();
      setVideos(data);
      if (data.length > 0 && !selectedVideo) {
        setSelectedVideo(data[0]);
      }
    } catch (err) {
      setError(err.message);
      console.error('Error fetching videos:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleVideoSelect = (video) => {
    setSelectedVideo(video);
  };

  const handleNext = () => {
    if (selectedVideo && videos.length > 0) {
      const currentIndex = videos.findIndex(v => v.id === selectedVideo.id);
      const nextIndex = (currentIndex + 1) % videos.length;
      setSelectedVideo(videos[nextIndex]);
    }
  };

  const handlePrev = () => {
    if (selectedVideo && videos.length > 0) {
      const currentIndex = videos.findIndex(v => v.id === selectedVideo.id);
      const prevIndex = (currentIndex - 1 + videos.length) % videos.length;
      setSelectedVideo(videos[prevIndex]);
    }
  };

  if (loading) {
    return (
      <div className="app">
        <div className="loading">Loading videos...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="app">
        <div className="error">Error: {error}</div>
        <button onClick={fetchVideos}>Retry</button>
      </div>
    );
  }

  if (videos.length === 0) {
    return (
      <div className="app">
        <div className="empty">No videos found. Add videos to the server/videos folder.</div>
      </div>
    );
  }

  return (
    <div className="app">
      <div className="sidebar">
        <h2>Library</h2>
        <div className="video-list">
          {videos.map((video) => (
            <div
              key={video.id}
              className={`video-item ${selectedVideo?.id === video.id ? 'active' : ''}`}
              onClick={() => handleVideoSelect(video)}
            >
              {video.title}
            </div>
          ))}
        </div>
      </div>
      <div className="main-content">
        {selectedVideo && (
          <VideoPlayer
            video={selectedVideo}
            onNext={handleNext}
            onPrev={handlePrev}
            hasNext={videos.length > 1}
            hasPrev={videos.length > 1}
          />
        )}
      </div>
    </div>
  );
}

export default App;


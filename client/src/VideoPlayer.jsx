import React, { useRef, useState, useEffect, useCallback } from 'react';
import './video-player.css';

function VideoPlayer({ video, onNext, onPrev, hasNext, hasPrev }) {
  const videoRef = useRef(null);
  const previewVideoRef = useRef(null);
  const playerRef = useRef(null);
  const progressBarRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const controlsTimeoutRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [autoplay, setAutoplay] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [hoverTime, setHoverTime] = useState(null);
  const [hoverPosition, setHoverPosition] = useState(0);
  const [showPreview, setShowPreview] = useState(false);
  
  // Debug and autoplay blocking states
  const [showDebugOverlay, setShowDebugOverlay] = useState(false);
  const [playError, setPlayError] = useState(null);
  const [showPlayPrompt, setShowPlayPrompt] = useState(false);
  const [lastRangeResponse, setLastRangeResponse] = useState(null);
  const [debugInfo, setDebugInfo] = useState({});

  const resumeKey = `resume:${video.url}`;

  // Keep track of last preview time to throttle preview seeks
  const lastPreviewTimeRef = useRef(0);
  const isRenderingPreviewRef = useRef(false);

  // Format time helper
  const formatTime = useCallback((seconds) => {
    if (isNaN(seconds) || !isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }, []);

  // Safe play function with promise handling
  const safePlay = useCallback(async (videoElement) => {
    if (!videoElement) return false;
    
    try {
      // Clear any previous errors
      setPlayError(null);
      setShowPlayPrompt(false);
      
      // Attempt to play
      await videoElement.play();
      
      // Success - UI will update via 'play' event listener
      console.log('[VideoPlayer] Play successful');
      return true;
    } catch (err) {
      // Handle autoplay blocking or other play errors
      console.warn('[VideoPlayer] play() rejected:', err);
      setPlayError(err.message || 'Playback failed');
      
      // Check if it's an autoplay policy error
      if (err.name === 'NotAllowedError' || err.name === 'NotSupportedError') {
        setShowPlayPrompt(true);
        console.warn('[VideoPlayer] Autoplay blocked - showing play prompt');
      } else {
        console.error('[VideoPlayer] Play error:', err);
      }
      return false;
    }
  }, []);

  // Update debug info
  const updateDebugInfo = useCallback(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;

    // Check for audio track info
    const hasAudio = videoElement.mozHasAudio !== false && 
                     (videoElement.webkitAudioDecodedByteCount > 0 || 
                      videoElement.readyState >= 2);

    setDebugInfo({
      readyState: videoElement.readyState,
      paused: videoElement.paused,
      muted: videoElement.muted,
      currentTime: videoElement.currentTime,
      duration: videoElement.duration,
      networkState: videoElement.networkState,
      readyStateText: ['HAVE_NOTHING', 'HAVE_METADATA', 'HAVE_CURRENT_DATA', 'HAVE_FUTURE_DATA', 'HAVE_ENOUGH_DATA'][videoElement.readyState] || 'UNKNOWN',
      hasAudio: hasAudio,
      lastPlayError: playError,
      lastRangeResponse: lastRangeResponse,
      videoUrl: videoElement.src
    });

    // Warn if video has duration but no audio detected
    if (videoElement.duration && videoElement.duration > 0 && !hasAudio) {
      console.warn('[VideoPlayer] Video may not have audio track or codec unsupported');
    }
  }, [playError, lastRangeResponse]);

  // Auto-hide controls logic
  const resetControlsTimeout = useCallback(() => {
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    setShowControls(true);
    // Hide controls after 3s if playing, keep visible if paused
    if (isPlaying) {
      controlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
      }, 3000);
    }
  }, [isPlaying]);

  // Show controls on interaction
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const handleMouseMove = () => resetControlsTimeout();
    const handleTouchStart = () => resetControlsTimeout();
    const handleMouseEnter = () => resetControlsTimeout();

    player.addEventListener('mousemove', handleMouseMove);
    player.addEventListener('touchstart', handleTouchStart);
    player.addEventListener('mouseenter', handleMouseEnter);

    return () => {
      player.removeEventListener('mousemove', handleMouseMove);
      player.removeEventListener('touchstart', handleTouchStart);
      player.removeEventListener('mouseenter', handleMouseEnter);
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, [resetControlsTimeout]);

  // Note: Video element requests are handled natively by the browser
  // To verify Range support, check DevTools Network tab for 206 responses
  // or use the curl command: curl -I -H "Range: bytes=0-1" "http://localhost:4000/video/filename.mp4"

  // Initialize preview video for thumbnails
  useEffect(() => {
    const previewVideo = previewVideoRef.current;
    if (!previewVideo) return;

    // Ensure preview video is loaded and ready
    const handlePreviewLoadedMetadata = () => {
      console.log('[VideoPlayer] Preview video metadata loaded, duration:', previewVideo.duration);
      // Preload some data to enable seeking
      if (previewVideo.duration > 0) {
        // Seek to a small time to trigger data loading
        previewVideo.currentTime = Math.min(1, previewVideo.duration / 10);
      }
    };

    const handlePreviewCanPlay = () => {
      console.log('[VideoPlayer] Preview video ready for thumbnails, readyState:', previewVideo.readyState);
    };

    const handlePreviewLoadedData = () => {
      console.log('[VideoPlayer] Preview video frame data loaded');
    };

    previewVideo.addEventListener('loadedmetadata', handlePreviewLoadedMetadata);
    previewVideo.addEventListener('canplay', handlePreviewCanPlay);
    previewVideo.addEventListener('loadeddata', handlePreviewLoadedData);

    return () => {
      previewVideo.removeEventListener('loadedmetadata', handlePreviewLoadedMetadata);
      previewVideo.removeEventListener('canplay', handlePreviewCanPlay);
      previewVideo.removeEventListener('loadeddata', handlePreviewLoadedData);
    };
  }, [video]);

  // Video event handlers and resume position
  useEffect(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;

    const handleTimeUpdate = () => {
      if (!isDragging) {
        setCurrentTime(videoElement.currentTime);
      }
      // Update buffered amount
      if (videoElement.buffered.length > 0) {
        const bufferedEnd = videoElement.buffered.end(videoElement.buffered.length - 1);
        setBuffered(bufferedEnd);
      }
      // Save position every 5 seconds
      if (Math.floor(videoElement.currentTime) % 5 === 0) {
        localStorage.setItem(resumeKey, videoElement.currentTime.toString());
      }
      updateDebugInfo();
    };

    const handleLoadedMetadata = () => {
      setDuration(videoElement.duration);

      // Apply resume position only after metadata is loaded
      const savedTime = localStorage.getItem(resumeKey);
      if (savedTime) {
        const time = parseFloat(savedTime);
        if (!isNaN(time) && time > 0 && time < videoElement.duration) {
          videoElement.currentTime = time;
        }
      }

      updateDebugInfo();
      console.log('[VideoPlayer] Metadata loaded, duration:', videoElement.duration);
    };

    const handleProgress = () => {
      if (videoElement.buffered.length > 0) {
        const bufferedEnd = videoElement.buffered.end(videoElement.buffered.length - 1);
        setBuffered(bufferedEnd);
      }
    };

    const handleCanPlay = () => {
      if (videoElement.readyState >= 2) {
        const savedTime = localStorage.getItem(resumeKey);
        if (savedTime) {
          const time = parseFloat(savedTime);
          if (!isNaN(time) && time > 0) {
            videoElement.currentTime = time;
          }
        }
      }
      updateDebugInfo();
      console.log('[VideoPlayer] Can play, readyState:', videoElement.readyState);
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setShowControls(true);
      if (autoplay && onNext) {
        localStorage.removeItem(resumeKey);
        setTimeout(() => {
          onNext();
        }, 500);
      }
    };

    const handlePlay = () => {
      setIsPlaying(true);
      setShowPlayPrompt(false);
      setPlayError(null);
      resetControlsTimeout();
      updateDebugInfo();
      console.log('[VideoPlayer] Video playing');
    };

    const handlePause = () => {
      setIsPlaying(false);
      setShowControls(true); // Keep controls visible when paused
      updateDebugInfo();
      console.log('[VideoPlayer] Video paused');
    };

    const handleWaiting = () => {
      console.log('[VideoPlayer] Video waiting for data');
      updateDebugInfo();
    };

    const handlePlaying = () => {
      console.log('[VideoPlayer] Video actually playing (buffered)');
      updateDebugInfo();
    };

    const handleError = (e) => {
      const error = videoElement.error;
      if (error) {
        console.error('[VideoPlayer] Video error:', {
          code: error.code,
          message: error.message,
          MEDIA_ERR_ABORTED: error.MEDIA_ERR_ABORTED,
          MEDIA_ERR_NETWORK: error.MEDIA_ERR_NETWORK,
          MEDIA_ERR_DECODE: error.MEDIA_ERR_DECODE,
          MEDIA_ERR_SRC_NOT_SUPPORTED: error.MEDIA_ERR_SRC_NOT_SUPPORTED
        });
        setPlayError(`Video error: ${error.message || 'Unknown error'}`);
      }
      updateDebugInfo();
    };

    videoElement.addEventListener('timeupdate', handleTimeUpdate);
    videoElement.addEventListener('loadedmetadata', handleLoadedMetadata);
    videoElement.addEventListener('progress', handleProgress);
    videoElement.addEventListener('canplay', handleCanPlay);
    videoElement.addEventListener('ended', handleEnded);
    videoElement.addEventListener('play', handlePlay);
    videoElement.addEventListener('pause', handlePause);
    videoElement.addEventListener('waiting', handleWaiting);
    videoElement.addEventListener('playing', handlePlaying);
    videoElement.addEventListener('error', handleError);

    // Initial debug update
    updateDebugInfo();

    return () => {
      videoElement.removeEventListener('timeupdate', handleTimeUpdate);
      videoElement.removeEventListener('loadedmetadata', handleLoadedMetadata);
      videoElement.removeEventListener('progress', handleProgress);
      videoElement.removeEventListener('canplay', handleCanPlay);
      videoElement.removeEventListener('ended', handleEnded);
      videoElement.removeEventListener('play', handlePlay);
      videoElement.removeEventListener('pause', handlePause);
      videoElement.removeEventListener('waiting', handleWaiting);
      videoElement.removeEventListener('playing', handlePlaying);
      videoElement.removeEventListener('error', handleError);
    };
  }, [video, resumeKey, autoplay, onNext, isDragging, resetControlsTimeout, updateDebugInfo, isMuted]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      const videoElement = videoRef.current;
      if (!videoElement) return;

      // Ignore if typing in input/textarea
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        return;
      }

      switch (e.key) {
        case ' ':
          e.preventDefault();
          togglePlayPause();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          if (e.shiftKey) {
            seekBySeconds(-10);
          } else {
            seekBySeconds(-5);
          }
          break;
        case 'ArrowRight':
          e.preventDefault();
          if (e.shiftKey) {
            seekBySeconds(10);
          } else {
            seekBySeconds(5);
          }
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          toggleMute();
          break;
        case 'd':
        case 'D':
          // Toggle debug overlay
          if (e.shiftKey) {
            e.preventDefault();
            setShowDebugOverlay(prev => !prev);
          }
          break;
        default:
          break;
      }
      resetControlsTimeout();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [resetControlsTimeout]);

  // Fullscreen change handler
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isFull = !!(
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement ||
        document.msFullscreenElement
      );
      setIsFullscreen(isFull);
      // Re-bind keyboard shortcuts when entering fullscreen
      if (isFull) {
        console.log('[VideoPlayer] Entered fullscreen');
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
    };
  }, []);

  // Play/Pause toggle with safe play
  const togglePlayPause = useCallback(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;

    // Use actual video state, not local state
    if (videoElement.paused) {
      safePlay(videoElement);
    } else {
      videoElement.pause();
    }
  }, [safePlay]);

  // Mute toggle
  const toggleMute = useCallback(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;

    videoElement.muted = !videoElement.muted;
    setIsMuted(videoElement.muted);
    console.log('[VideoPlayer] Muted:', videoElement.muted);
  }, []);

  // Handle user click to play (when autoplay blocked)
  const handleUserPlayClick = useCallback(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;

    // Unmute if muted and try to play
    if (videoElement.muted) {
      videoElement.muted = false;
      setIsMuted(false);
    }
    safePlay(videoElement);
  }, [safePlay]);

  // Seek by seconds
  const seekBySeconds = useCallback((seconds) => {
    const videoElement = videoRef.current;
    if (!videoElement || !duration) return;

    const newTime = Math.max(0, Math.min(duration, videoElement.currentTime + seconds));
    videoElement.currentTime = newTime;
    setCurrentTime(newTime);
  }, [duration]);

  // Seek to percentage (0-1)
  const seekToPercent = useCallback((percent) => {
    const videoElement = videoRef.current;
    if (!videoElement || !duration) return;

    const newTime = percent * duration;
    videoElement.currentTime = newTime;
    setCurrentTime(newTime);
  }, [duration]);

  // Progress bar click handler
  const handleProgressClick = useCallback((e) => {
    const progressBar = progressBarRef.current;
    if (!progressBar || !duration) return;

    const rect = progressBar.getBoundingClientRect();
    const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekToPercent(percent);
    resetControlsTimeout();
  }, [duration, seekToPercent, resetControlsTimeout]);

  // Progress bar mouse move (for hover time tooltip)
  const handleProgressMouseMove = useCallback((e) => {
    const progressBar = progressBarRef.current;
    const previewVideo = previewVideoRef.current;
    const previewCanvas = previewCanvasRef.current;
    if (!progressBar || !duration) return;

    const rect = progressBar.getBoundingClientRect();
    const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const time = percent * duration;

    setHoverTime(time);
    setHoverPosition(e.clientX - rect.left);
    setShowPreview(true);

    // Only generate thumbnail if preview video and canvas are available
    if (previewVideo && previewCanvas && previewVideo.readyState >= 2) {
      // Throttle preview rendering to avoid excessive seeks
      if (!isRenderingPreviewRef.current && Math.abs(time - lastPreviewTimeRef.current) > 0.5) {
        isRenderingPreviewRef.current = true;
        lastPreviewTimeRef.current = time;

        const renderPreview = () => {
          const ctx = previewCanvas.getContext('2d');
          if (!ctx) {
            isRenderingPreviewRef.current = false;
            return;
          }

          const width = previewCanvas.width;
          const height = previewCanvas.height;

          try {
            // Check if video has a valid frame to draw
            if (previewVideo.readyState >= 2 && previewVideo.videoWidth > 0 && previewVideo.videoHeight > 0) {
              // Clear and draw the frame
              ctx.clearRect(0, 0, width, height);
              ctx.drawImage(previewVideo, 0, 0, width, height);
            } else {
              // Video not ready yet, try again after a short delay
              setTimeout(() => {
                if (previewVideo.readyState >= 2 && previewVideo.videoWidth > 0) {
                  ctx.clearRect(0, 0, width, height);
                  ctx.drawImage(previewVideo, 0, 0, width, height);
                }
                isRenderingPreviewRef.current = false;
              }, 100);
              return;
            }
          } catch (err) {
            console.warn('[VideoPlayer] Failed to draw preview frame:', err);
          } finally {
            isRenderingPreviewRef.current = false;
          }
        };

        // Seek preview video to hovered time, then draw when frame is loaded
        const handleSeeked = () => {
          // Wait for the frame to actually be decoded and available
          const tryRender = () => {
            if (previewVideo.readyState >= 4) {
              // HAVE_ENOUGH_DATA - frame should be ready
              requestAnimationFrame(() => {
                renderPreview();
              });
            } else {
              // Wait a bit more for frame to decode
              setTimeout(() => {
                requestAnimationFrame(() => {
                  renderPreview();
                });
              }, 50);
            }
          };

          // Use both seeked and loadeddata events for better reliability
          const handleLoadedData = () => {
            previewVideo.removeEventListener('loadeddata', handleLoadedData);
            tryRender();
          };

          previewVideo.addEventListener('loadeddata', handleLoadedData, { once: true });
          
          // Fallback: if loadeddata doesn't fire, try after seeked
          setTimeout(() => {
            if (isRenderingPreviewRef.current) {
              tryRender();
            }
          }, 100);
        };

        // Only seek if video is ready
        if (previewVideo.readyState >= 2) {
          previewVideo.addEventListener('seeked', handleSeeked, { once: true });
          previewVideo.currentTime = time;
        } else {
          // Wait for video to be ready
          const handleCanPlay = () => {
            previewVideo.removeEventListener('canplay', handleCanPlay);
            previewVideo.addEventListener('seeked', handleSeeked, { once: true });
            previewVideo.currentTime = time;
          };
          previewVideo.addEventListener('canplay', handleCanPlay, { once: true });
        }
      }
    }

    resetControlsTimeout();
  }, [duration, resetControlsTimeout]);

  const handleProgressMouseLeave = useCallback(() => {
    setHoverTime(null);
    setShowPreview(false);
  }, []);

  // Progress bar drag handlers
  const handleProgressMouseDown = useCallback((e) => {
    setIsDragging(true);
    const progressBar = progressBarRef.current;
    if (!progressBar || !duration) return;

    const rect = progressBar.getBoundingClientRect();
    const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekToPercent(percent);
    
    // Handle drag outside the progress bar
    const handleMouseMove = (moveEvent) => {
      const newRect = progressBar.getBoundingClientRect();
      const newPercent = Math.max(0, Math.min(1, (moveEvent.clientX - newRect.left) / newRect.width));
      seekToPercent(newPercent);
      const time = newPercent * duration;
      setHoverTime(time);
      setHoverPosition(moveEvent.clientX - newRect.left);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, [duration, seekToPercent]);

  // Fullscreen toggle
  const toggleFullscreen = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;

    if (!isFullscreen) {
      if (player.requestFullscreen) {
        player.requestFullscreen();
      } else if (player.webkitRequestFullscreen) {
        player.webkitRequestFullscreen();
      } else if (player.mozRequestFullScreen) {
        player.mozRequestFullScreen();
      } else if (player.msRequestFullscreen) {
        player.msRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      } else if (document.mozCancelFullScreen) {
        document.mozCancelFullScreen();
      } else if (document.msExitFullscreen) {
        document.msExitFullscreen();
      }
    }
  }, [isFullscreen]);

  const videoUrl = `http://localhost:4000${video.url}`;
  const subtitleUrl = video.subtitle ? `http://localhost:4000${video.subtitle}` : null;
  const progressPercent = duration ? (currentTime / duration) * 100 : 0;
  const bufferedPercent = duration ? (buffered / duration) * 100 : 0;

  return (
    <div className="video-player-container">
      <div className="video-info">
        <h2>{video.title}</h2>
      </div>

      <div className="player" ref={playerRef}>
        {/* Main playback video */}
        <video
          ref={videoRef}
          src={videoUrl}
          preload="metadata"
          crossOrigin="anonymous"
        >
          {subtitleUrl && (
            <track
              kind="subtitles"
              srcLang="en"
              src={subtitleUrl}
              default
            />
          )}
          Your browser does not support the video tag.
        </video>

        {/* Hidden preview video used only for thumbnails on hover.
            It shares the same source but is muted and off-screen.
            We seek this video to the hover time and draw a frame into a canvas.
            crossOrigin=\"anonymous\" is required so the frame can be drawn to canvas
            when the video is served from http://localhost:4000. */}
        <video
          ref={previewVideoRef}
          src={videoUrl}
          preload="metadata"
          muted
          crossOrigin="anonymous"
          className="preview-video-hidden"
        />

        {/* Autoplay Blocked Overlay */}
        {showPlayPrompt && (
          <div className="play-prompt-overlay" onClick={handleUserPlayClick}>
            <div className="play-prompt-content">
              <button className="play-prompt-button" onClick={handleUserPlayClick}>
                ▶ Play
              </button>
              <p>Click to start playback</p>
              {playError && <p className="play-error-hint">{playError}</p>}
            </div>
          </div>
        )}

        {/* Overlay Controls */}
        <div className={`controls-overlay ${showControls ? '' : 'hidden'}`}>
          {/* Progress Bar */}
          <div className="progress-container">
            <div
              className="progress-bar"
              ref={progressBarRef}
              onClick={handleProgressClick}
              onMouseMove={handleProgressMouseMove}
              onMouseLeave={handleProgressMouseLeave}
              onMouseDown={handleProgressMouseDown}
            >
              <div className="progress-buffered" style={{ width: `${bufferedPercent}%` }} />
              <div className="progress-played" style={{ width: `${progressPercent}%` }} />
              <div
                className="progress-thumb"
                style={{ left: `${progressPercent}%` }}
              />
              {/* Time + thumbnail preview tooltip */}
              {hoverTime !== null && (
                <div
                  className="progress-tooltip"
                  style={{ left: `${hoverPosition}px` }}
                >
                  <canvas
                    ref={previewCanvasRef}
                    className="preview-canvas"
                    width={160}
                    height={90}
                    style={{ display: showPreview ? 'block' : 'none' }}
                  />
                  <div className="preview-time">
                    {formatTime(hoverTime)}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Control Buttons Row */}
          <div className="controls-row">
            <div className="controls-left">
              <button
                className="control-btn play-pause-btn"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? '⏸' : '▶'}
              </button>
              <button
                className="control-btn"
                onClick={() => seekBySeconds(-10)}
                aria-label="Rewind 10 seconds"
              >
                ⏪ 10s
              </button>
              <button
                className="control-btn"
                onClick={() => seekBySeconds(10)}
                aria-label="Forward 10 seconds"
              >
                10s ⏩
              </button>
              <button
                className="control-btn"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? '🔇' : '🔊'}
              </button>
              <div className="time-display-inline">
                {formatTime(currentTime)} / {formatTime(duration)}
              </div>
            </div>

            <div className="controls-right">
              <button
                className="control-btn"
                onClick={onPrev}
                disabled={!hasPrev}
                aria-label="Previous video"
              >
                ⏮ Prev
              </button>
              <button
                className="control-btn"
                onClick={onNext}
                disabled={!hasNext}
                aria-label="Next video"
              >
                Next ⏭
              </button>
              <button
                className="control-btn"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              >
                {isFullscreen ? '⛶' : '⛶'}
              </button>
            </div>
          </div>

          {/* Autoplay Toggle */}
          <div className="controls-bottom">
            <label className="autoplay-toggle">
              <input
                type="checkbox"
                checked={autoplay}
                onChange={(e) => setAutoplay(e.target.checked)}
              />
              <span>Autoplay Next</span>
            </label>
          </div>
        </div>

        {/* Debug Overlay (Shift+D to toggle) */}
        {showDebugOverlay && (
          <div className="debug-overlay">
            <div className="debug-content">
              <h3>Debug Info (Shift+D to hide)</h3>
              <div className="debug-info">
                <div><strong>Ready State:</strong> {debugInfo.readyStateText} ({debugInfo.readyState})</div>
                <div><strong>Paused:</strong> {String(debugInfo.paused)}</div>
                <div><strong>Muted:</strong> {String(debugInfo.muted)}</div>
                <div><strong>Current Time:</strong> {debugInfo.currentTime?.toFixed(2)}s</div>
                <div><strong>Duration:</strong> {debugInfo.duration?.toFixed(2)}s</div>
                <div><strong>Network State:</strong> {debugInfo.networkState}</div>
                <div><strong>Has Audio:</strong> {String(debugInfo.hasAudio)}</div>
                <div><strong>Last Range Response:</strong> {debugInfo.lastRangeResponse || 'Not tested'}</div>
                {debugInfo.lastPlayError && (
                  <div><strong>Last Play Error:</strong> <span className="error-text">{debugInfo.lastPlayError}</span></div>
                )}
                <div><strong>Video URL:</strong> <code>{debugInfo.videoUrl}</code></div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default VideoPlayer;

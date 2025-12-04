# Video Player Testing & Troubleshooting Guide

## Quick Start

1. **Start the backend server:**
   ```bash
   cd server
   npm install
   npm start
   ```
   Server runs on `http://localhost:4000`

2. **Start the frontend client:**
   ```bash
   cd client
   npm install
   npm run dev
   ```
   Client runs on `http://localhost:5173`

3. **Add video files:**
   - Place video files (`.mp4`, `.m4v`, `.mov`, `.webm`, `.mkv`) in `server/videos/`
   - Optional: Add matching `.vtt` subtitle files in `server/subtitles/`

## Testing Range Request Support (Server)

### Verify Range Request Support

Test if the server properly handles Range requests with this command:

```bash
curl -I -H "Range: bytes=0-1" "http://localhost:4000/video/your-video.mp4"
```

**Expected Output (Success):**
```
HTTP/1.1 206 Partial Content
Accept-Ranges: bytes
Content-Range: bytes 0-1/12345678
Content-Type: video/mp4
Content-Length: 2
```

**If you see `HTTP/1.1 200 OK` instead:**
- The server is not handling Range requests properly
- Video seeking will not work correctly
- Check `server/index.js` to ensure Range header parsing is correct

### Test Full Range Request

```bash
curl -I -H "Range: bytes=1000-2000" "http://localhost:4000/video/your-video.mp4"
```

Should return `206 Partial Content` with `Content-Range: bytes 1000-2000/totalsize`

## Keyboard Shortcuts

- **Space** - Play/Pause
- **Left Arrow** - Seek backward 5 seconds
- **Right Arrow** - Seek forward 5 seconds
- **Shift + Left Arrow** - Seek backward 10 seconds
- **Shift + Right Arrow** - Seek forward 10 seconds
- **F** - Toggle fullscreen
- **M** - Toggle mute
- **Shift + D** - Toggle debug overlay

## Testing Play/Pause Functionality

### Acceptance Tests

1. **Click Play Button:**
   - Click the overlay Play button (▶)
   - Video should start playing immediately
   - Audio should be audible (if not muted)
   - Button should change to Pause (⏸)

2. **Click Pause Button:**
   - Click the overlay Pause button (⏸)
   - Video should stop immediately
   - Button should change to Play (▶)

3. **Keyboard Space:**
   - Press Space key
   - Should toggle play/pause
   - Works even when controls are hidden

### Expected Console Output

When video plays successfully:
```
[VideoPlayer] Play successful
[VideoPlayer] Video playing
[VideoPlayer] Video actually playing (buffered)
```

When autoplay is blocked:
```
[VideoPlayer] play() rejected: NotAllowedError: play() failed because the user didn't interact with the document first
[VideoPlayer] Autoplay blocked - showing play prompt
```

## Testing Progress Bar Seeking

1. **Click Progress Bar:**
   - Click anywhere on the progress bar
   - Video should jump to that time immediately
   - Check DevTools Network tab - should see Range requests (206 responses)

2. **Drag Progress Thumb:**
   - Click and drag the progress thumb
   - Video should scrub smoothly
   - Time display should update in real-time

3. **Verify Range Requests:**
   - Open browser DevTools → Network tab
   - Click on progress bar
   - Look for requests to `/video/...`
   - Status should be `206 Partial Content`
   - Request headers should include `Range: bytes=...`

## Audio Troubleshooting

### If Video Plays But No Audio

1. **Check Mute State:**
   - Click the mute/unmute button (🔊/🔇)
   - Ensure video is not muted
   - Check system audio settings

2. **Check Audio Codec:**
   - Press **Shift + D** to open debug overlay
   - Check "Has Audio" value
   - If `false`, the video may not have an audio track or codec is unsupported

3. **Recommended Codecs:**
   - **Video:** H.264 (most compatible)
   - **Audio:** AAC (most compatible)
   - Use `ffmpeg` to re-encode if needed:
     ```bash
     ffmpeg -i input.mp4 -c:v libx264 -c:a aac output.mp4
     ```

4. **Browser Console Warnings:**
   - If you see: `[VideoPlayer] Video may not have audio track or codec unsupported`
   - The video file likely needs re-encoding with AAC audio

### Audio Codec Verification

Check if your video has audio:
```bash
ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of default=noprint_wrappers=1:nokey=1 your-video.mp4
```

Should output: `aac` (or another supported codec)

## Autoplay Blocking Handling

### When Autoplay is Blocked

Browsers block autoplay with sound by default. The player handles this:

1. **Autoplay Blocked UI:**
   - A prominent "Play" button overlay appears
   - Click it to start playback
   - Video will unmute automatically if needed

2. **User Interaction Required:**
   - After user clicks Play, autoplay restrictions are lifted
   - Subsequent play/pause works normally

3. **Muted Autoplay (Optional):**
   - Browsers often allow muted autoplay
   - Current implementation requires user click for unmuted playback

## Debug Overlay

Press **Shift + D** to toggle the debug overlay. It shows:

- **Ready State** - Video loading state
- **Paused** - Current play/pause state
- **Muted** - Audio mute state
- **Current Time** - Playback position
- **Duration** - Total video length
- **Network State** - Connection status
- **Has Audio** - Audio track detection
- **Last Range Response** - Server Range support status
- **Last Play Error** - Any playback errors
- **Video URL** - Current video source

## Common Issues & Solutions

### Issue: Play button doesn't start video

**Check:**
1. Open browser console for error messages
2. Check debug overlay (Shift + D) for "Last Play Error"
3. Verify video file exists in `server/videos/`
4. Check server is running on port 4000
5. Verify CORS is enabled on server

**Solution:**
- If autoplay blocked: Click the play prompt overlay
- If network error: Check server logs
- If codec error: Re-encode video with H.264/AAC

### Issue: No audio

**Check:**
1. Debug overlay → "Has Audio" should be `true`
2. Debug overlay → "Muted" should be `false`
3. System audio is not muted
4. Browser tab is not muted

**Solution:**
- Click unmute button
- Re-encode video with AAC audio codec
- Check browser audio permissions

### Issue: Seeking doesn't work

**Check:**
1. DevTools Network tab → Look for Range requests
2. Server should return `206 Partial Content`
3. Test with curl command (see above)

**Solution:**
- Verify server Range support with curl test
- Check server logs for errors
- Ensure video file is not corrupted

### Issue: Controls don't appear/hide

**Check:**
1. Move mouse over video → Controls should appear
2. Wait 3 seconds while playing → Controls should hide
3. Pause video → Controls should stay visible

**Solution:**
- This is expected behavior
- Controls auto-hide after 3s of inactivity
- Controls stay visible when paused

## Network Verification Checklist

- [ ] Server returns `206 Partial Content` for Range requests
- [ ] `Accept-Ranges: bytes` header is present
- [ ] `Content-Range` header is correct
- [ ] `Content-Type` matches video format (e.g., `video/mp4`)
- [ ] CORS headers allow requests from `http://localhost:5173`
- [ ] No CORS errors in browser console

## Video Format Recommendations

For best compatibility:
- **Container:** MP4
- **Video Codec:** H.264
- **Audio Codec:** AAC
- **Resolution:** Any (1080p recommended)
- **Bitrate:** Reasonable (5-10 Mbps for 1080p)

Convert with ffmpeg:
```bash
ffmpeg -i input.mp4 -c:v libx264 -preset medium -crf 23 -c:a aac -b:a 128k output.mp4
```

## Manual Testing Checklist

- [ ] Play button starts playback
- [ ] Pause button stops playback
- [ ] Space key toggles play/pause
- [ ] Progress bar click jumps to time
- [ ] Progress bar drag scrubs video
- [ ] -10s/+10s buttons work
- [ ] Prev/Next buttons work
- [ ] Mute toggle works
- [ ] Fullscreen toggle works
- [ ] Controls auto-hide after 3s
- [ ] Controls reappear on mouse move
- [ ] Keyboard shortcuts work
- [ ] Range requests show in DevTools (206 status)
- [ ] Audio plays when not muted
- [ ] Resume position loads on video change
- [ ] Autoplay next works when enabled

## Server Logs

Watch server console for:
- `Server running on http://localhost:4000`
- Video file requests
- Range request handling
- Any errors

## Browser Console Logs

Watch browser console for:
- `[VideoPlayer] Play successful`
- `[VideoPlayer] Video playing`
- `[VideoPlayer] ✓ Range request successful (206 Partial Content)`
- Any warnings or errors

If you see errors, check the debug overlay (Shift + D) for detailed state information.


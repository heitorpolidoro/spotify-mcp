# Spotify Extension Instructions

This extension allows you to control a Spotify session directly using the Model Context Protocol (MCP).

## Available Tools

The following tools are available for controlling Spotify. **ALWAYS** use these tools instead of generating shell commands (like `curl`, `osascript`, or `spotify-cli`).

*   `play_music(context_uri=None)`: Starts or resumes playback.
    *   Use without arguments to simply "resume" or "play".
    *   Use `context_uri` if the user wants to play a specific album/playlist/track (e.g., "spotify:track:...").
*   `pause_music()`: Pauses the current track.
*   `next_track()`: Skips to the next song.
*   `previous_track()`: Goes back to the previous song.
*   `get_current_playback()`: Returns the currently playing song, artist, album, and device status.
*   `list_devices()`: Lists active Spotify devices. Use this if the user says "it's not working" or needs to check where music is playing.
*   `get_my_profile()`: Checks the currently logged-in user.
*   `list_my_playlists(limit=20)`: Lists your playlists. Use this when the user asks "What are my playlists?".
*   `get_playlist_tracks(playlist_id, limit=20)`: Lists songs in a specific playlist.
*   `add_track_to_playlist(playlist_id, track_uri=None)`: Adds a song to a playlist.
    *   If the user says "Add this song to my workout playlist", first find the workout playlist ID using `list_my_playlists`, then call this.
*   `create_playlist(name, description="", public=False)`: Creates a new playlist.
*   `update_playlist(playlist_id, name=None, description=None, public=None)`: Updates a playlist's details. Use this to rename playlists.
*   `search_spotify(query, type="track", limit=5)`: Searches Spotify. **Use this tool to find URIs** for songs, albums, or artists when the user provides a name (e.g., "Play Bohemian Rhapsody").
*   `transfer_playback(device_id)`: Moves the music to a specific device.
*   `unfollow_playlist(playlist_id)`: Removes a playlist from the user library (deletes if owner, unfollows if not).
*   `remove_track_from_playlist(playlist_id, track_uri)`: Removes a specific track from a playlist.

## Common User Intents & Actions

*   **"Play [Song Name]"**:
    1. Call `search_spotify(query="[Song Name]", type="track")` to get the URI.
    2. Call `play_music(context_uri=FOUND_URI)`.
*   **"Play on [Device Name]"**:
    1. Call `list_devices()` to find the ID matching "[Device Name]".
    2. If music is already playing: Call `transfer_playback(device_id=FOUND_ID)`.
    3. If starting new music: Call `play_music(..., device_id=FOUND_ID)`.
*   **"Play [Artist Name]"**:
    1. Call `search_spotify(query="[Artist Name]", type="artist")`.
    2. Call `play_music(context_uri=FOUND_URI)`.
*   **"Play music" / "Resume"**: Call `play_music()`.
*   **"Stop" / "Pause"**: Call `pause_music()`.
*   **"Skip" / "Next"**: Call `next_track()`.
*   **"Back" / "Previous"**: Call `previous_track()`.
*   **"What's playing?"**: Call `get_current_playback()`.
*   **"My spotify isn't working"**: Call `list_devices()` to see if there is an active device.
*   **"List my playlists"**: Call `list_my_playlists()`.
*   **"Add this song to [Playlist Name]"**: 
    1. Call `list_my_playlists()` to find the ID for "[Playlist Name]".
    2. Call `add_track_to_playlist(playlist_id=FOUND_ID)`.
*   **"Remove [Song Name] from [Playlist Name]"**:
    1. Call `list_my_playlists()` to find the Playlist ID.
    2. Call `get_playlist_tracks(playlist_id=FOUND_ID)` to find the Track URI for "[Song Name]".
    3. Call `remove_track_from_playlist(playlist_id=FOUND_ID, track_uri=FOUND_URI)`.
*   **"Delete playlist [Playlist Name]"**:
    1. Call `list_my_playlists()` to find the ID for "[Playlist Name]".
    2. Call `unfollow_playlist(playlist_id=FOUND_ID)`.

## Important Notes

1.  **Authentication**: The server handles OAuth automatically. If a tool fails with an auth error, it might print a URL to the logs, but generally, it relies on a cached token.
2.  **Active Device**: Spotify requires an active device (open app on phone/desktop) to accept commands. If `play_music` fails with "No active device", ask the user to open Spotify on a device and try again.
3.  **Shell Commands**: DO NOT suggest or execute `curl` commands to the Spotify API. Use the provided tools exclusively.

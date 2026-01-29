import os
import asyncio
import logging
from typing import Any

from mcp.server.fastmcp import FastMCP
from spotipy import Spotify
from spotipy.oauth2 import SpotifyOAuth
from dotenv import load_dotenv

# Load environment variables
from pathlib import Path
env_path = Path(__file__).parent.parent.parent / '.env'
load_dotenv(dotenv_path=env_path)

# Initialize FastMCP server
mcp = FastMCP("spotify-mcp")

import sys

# Configure Logging to write to stderr explicitly
logging.basicConfig(level=logging.INFO, stream=sys.stderr)
logger = logging.getLogger(__name__)

def get_spotify_client() -> Spotify:
    """
    Initializes and returns a Spotify client with OAuth authentication.
    """
    scope = (
        "user-read-playback-state "
        "user-modify-playback-state "
        "user-read-currently-playing "
        "playlist-read-private "
        "playlist-modify-public "
        "playlist-modify-private"
    )
    
    # Path to store the token
    cache_path = os.path.join(os.path.dirname(__file__), "../../.spotify_cache")
    
    auth_manager = SpotifyOAuth(
        scope=scope,
        open_browser=True,
        cache_path=cache_path
    )
    return Spotify(auth_manager=auth_manager)

@mcp.tool()
def list_my_playlists(limit: int = 20) -> str:
    """
    Lists the current user's playlists.
    """
    try:
        sp = get_spotify_client()
        playlists = sp.current_user_playlists(limit=limit)
        
        if not playlists or not playlists.get('items'):
            return "No playlists found."
            
        result = []
        for p in playlists['items']:
            result.append(f"- {p['name']} (Tracks: {p['tracks']['total']}) ID: {p['id']}")
            
        return "\n".join(result)
    except Exception as e:
        return f"Error listing playlists: {str(e)}"

@mcp.tool()
def get_playlist_tracks(playlist_id: str, limit: int = 20) -> str:
    """
    Lists tracks in a specific playlist.
    """
    try:
        sp = get_spotify_client()
        tracks = sp.playlist_tracks(playlist_id, limit=limit)
        
        if not tracks or not tracks.get('items'):
            return "No tracks found in this playlist."
            
        result = []
        for item in tracks['items']:
            track = item['track']
            artist = ", ".join([a['name'] for a in track['artists']])
            result.append(f"- {track['name']} by {artist} (URI: {track['uri']})")
            
        return "\n".join(result)
    except Exception as e:
        return f"Error getting tracks: {str(e)}"

@mcp.tool()
def add_track_to_playlist(playlist_id: str, track_uri: str = None) -> str:
    """
    Adds a track to a playlist. If track_uri is not provided, adds the currently playing track.
    """
    try:
        sp = get_spotify_client()
        
        if not track_uri:
            current = sp.current_playback()
            if not current or not current.get('item'):
                return "No track currently playing and no track_uri provided."
            track_uri = current['item']['uri']
            track_name = current['item']['name']
        else:
            track_name = track_uri # fallback name
            
        sp.playlist_add_items(playlist_id, [track_uri])
        return f"Added '{track_name}' to playlist {playlist_id}."
    except Exception as e:
        return f"Error adding track to playlist: {str(e)}"

@mcp.tool()
def create_playlist(name: str, description: str = "", public: bool = False) -> str:
    """
    Creates a new playlist for the current user.
    """
    try:
        sp = get_spotify_client()
        user_id = sp.current_user()['id']
        playlist = sp.user_playlist_create(user_id, name, public=public, description=description)
        return f"Created playlist '{name}' (ID: {playlist['id']})"
    except Exception as e:
        return f"Error creating playlist: {str(e)}"

@mcp.tool()
def update_playlist(playlist_id: str, name: str = None, description: str = None, public: bool = None) -> str:
    """
    Updates a playlist's details (name, description, visibility).
    """
    try:
        sp = get_spotify_client()
        sp.playlist_change_details(playlist_id, name=name, description=description, public=public)
        update_msg = f"Updated playlist {playlist_id}: "
        if name: update_msg += f"Name -> {name}. "
        if description: update_msg += f"Description updated. "
        return update_msg
    except Exception as e:
        return f"Error updating playlist: {str(e)}"

@mcp.tool()
def search_spotify(query: str, type: str = "track", limit: int = 5) -> str:
    """
    Searches for items on Spotify.
    :param query: The search term (e.g. "Bohemian Rhapsody", "Beatles")
    :param type: The type of item to search for. Allowed values: "album", "artist", "playlist", "track", "show", "episode". Default is "track".
    :param limit: Number of results to return.
    """
    try:
        sp = get_spotify_client()
        results = sp.search(q=query, type=type, limit=limit)
        
        output = []
        if type == 'track' and results.get('tracks'):
            for item in results['tracks']['items']:
                artist = ", ".join([a['name'] for a in item['artists']])
                output.append(f"- [Track] {item['name']} by {artist} (URI: {item['uri']})")
        
        elif type == 'album' and results.get('albums'):
            for item in results['albums']['items']:
                artist = ", ".join([a['name'] for a in item['artists']])
                output.append(f"- [Album] {item['name']} by {artist} (URI: {item['uri']})")

        elif type == 'artist' and results.get('artists'):
            for item in results['artists']['items']:
                output.append(f"- [Artist] {item['name']} (URI: {item['uri']})")
                
        elif type == 'playlist' and results.get('playlists'):
            for item in results['playlists']['items']:
                output.append(f"- [Playlist] {item['name']} by {item['owner']['display_name']} (URI: {item['uri']})")
        
        else:
            return f"No results found for '{query}' of type '{type}'."
            
        return "\n".join(output)
    except Exception as e:
        return f"Error searching Spotify: {str(e)}"

@mcp.tool()
def get_my_profile() -> str:
    """
    Returns the profile information of the currently authenticated Spotify user.
    Useful for verifying connectivity and authentication.
    """
    try:
        sp = get_spotify_client()
        user = sp.current_user()
        if user:
            return f"Logged in as: {user['display_name']} (ID: {user['id']})"
        return "Could not retrieve user profile."
    except Exception as e:
        logger.error(f"Error fetching profile: {e}")
        return f"Error: {str(e)}"

@mcp.tool()
def list_devices() -> str:
    """
    Lists available devices for playback.
    """
    try:
        sp = get_spotify_client()
        devices = sp.devices()
        if not devices or not devices.get('devices'):
            return "No active devices found. Open Spotify on a device."
        
        device_list = []
        for d in devices['devices']:
            status = "[Active]" if d['is_active'] else ""
            device_list.append(f"- {d['name']} ({d['type']}) {status} ID: {d['id']}")
        
        return "\n".join(device_list)
    except Exception as e:
        return f"Error listing devices: {str(e)}"

@mcp.tool()
def get_current_playback() -> str:
    """
    Gets information about the currently playing track.
    """
    try:
        sp = get_spotify_client()
        current = sp.current_playback()
        
        if not current or not current.get('item'):
            return "Nothing currently playing."
            
        item = current['item']
        artist = ", ".join([a['name'] for a in item['artists']])
        track = item['name']
        album = item['album']['name']
        status = "Playing" if current['is_playing'] else "Paused"
        device = current['device']['name']
        
        return f"[{status}] {track} by {artist}\nAlbum: {album}\nDevice: {device}"
    except Exception as e:
        return f"Error getting playback status: {str(e)}"

@mcp.tool()
def play_music(context_uri: str = None, device_id: str = None) -> str:
    """
    Starts or resumes playback. 
    Optionally accepts a Spotify URI to play specific content.
    Optionally accepts a device_id to play on a specific device.
    """
    try:
        sp = get_spotify_client()
        if context_uri:
            # Determine if it's a track list or a context (album/playlist)
            if "track" in context_uri:
                sp.start_playback(uris=[context_uri], device_id=device_id)
            else:
                sp.start_playback(context_uri=context_uri, device_id=device_id)
            return f"Started playing: {context_uri}"
        else:
            sp.start_playback(device_id=device_id)
            return "Resumed playback."
    except Exception as e:
        return f"Error starting playback: {str(e)}"

@mcp.tool()
def transfer_playback(device_id: str) -> str:
    """
    Transfers playback to a new device.
    """
    try:
        sp = get_spotify_client()
        sp.transfer_playback(device_id=device_id, force_play=True)
        return f"Playback transferred to device {device_id}."
    except Exception as e:
        return f"Error transferring playback: {str(e)}"

@mcp.tool()
def pause_music() -> str:
    """
    Pauses the current playback.
    """
    try:
        sp = get_spotify_client()
        sp.pause_playback()
        return "Playback paused."
    except Exception as e:
        return f"Error pausing playback: {str(e)}"

@mcp.tool()
def next_track() -> str:
    """
    Skips to the next track.
    """
    try:
        sp = get_spotify_client()
        sp.next_track()
        return "Skipped to next track."
    except Exception as e:
        return f"Error skipping track: {str(e)}"

@mcp.tool()
def previous_track() -> str:
    """
    Skips to the previous track.
    """
    try:
        sp = get_spotify_client()
        sp.previous_track()
        return "Skipped to previous track."
    except Exception as e:
        return f"Error skipping track: {str(e)}"

if __name__ == "__main__":
    mcp.run()

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { getSpotifyClient, saveTokens } from './auth.js';

const server = new Server(
  {
    name: 'spotify-mcp',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

/**
 * Helper to handle Spotify API errors and re-auth requirements.
 */
async function handleSpotifyCall<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    if (error.statusCode === 401) {
      throw new Error('Spotify authentication expired or invalid. Please re-authenticate.');
    }
    throw error;
  }
}

// --- Tool Definitions ---

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'get_my_profile',
        description: 'Returns the profile information of the currently authenticated Spotify user.',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'list_my_playlists',
        description: "Lists the current user's playlists.",
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number', default: 20 },
          },
        },
      },
      {
        name: 'get_playlist_tracks',
        description: 'Lists tracks in a specific playlist.',
        inputSchema: {
          type: 'object',
          properties: {
            playlist_id: { type: 'string' },
            limit: { type: 'number', default: 20 },
          },
          required: ['playlist_id'],
        },
      },
      {
        name: 'create_playlist',
        description: 'Creates a new playlist for the current user.',
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            description: { type: 'string' },
            public: { type: 'boolean', default: false },
          },
          required: ['name'],
        },
      },
      {
        name: 'update_playlist',
        description: "Updates a playlist's details.",
        inputSchema: {
          type: 'object',
          properties: {
            playlist_id: { type: 'string' },
            name: { type: 'string' },
            description: { type: 'string' },
            public: { type: 'boolean' },
          },
          required: ['playlist_id'],
        },
      },
      {
        name: 'unfollow_playlist',
        description: 'Removes a playlist from the user library (deletes if owner, unfollows if not).',
        inputSchema: {
          type: 'object',
          properties: {
            playlist_id: { type: 'string' },
          },
          required: ['playlist_id'],
        },
      },
      {
        name: 'add_track_to_playlist',
        description: 'Adds a track to a playlist.',
        inputSchema: {
          type: 'object',
          properties: {
            playlist_id: { type: 'string' },
            track_uri: { type: 'string', description: 'Optional: Spotify track URI. If omitted, adds currently playing track.' },
          },
          required: ['playlist_id'],
        },
      },
      {
        name: 'remove_track_from_playlist',
        description: 'Removes a track from a playlist.',
        inputSchema: {
          type: 'object',
          properties: {
            playlist_id: { type: 'string' },
            track_uri: { type: 'string' },
          },
          required: ['playlist_id', 'track_uri'],
        },
      },
      {
        name: 'search_spotify',
        description: 'Searches for items on Spotify.',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            type: { type: 'string', enum: ['track', 'album', 'artist', 'playlist'], default: 'track' },
            limit: { type: 'number', default: 5 },
          },
          required: ['query'],
        },
      },
      {
        name: 'list_devices',
        description: 'Lists available devices for playback.',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'get_current_playback',
        description: 'Gets information about the currently playing track.',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'play_music',
        description: 'Starts or resumes playback.',
        inputSchema: {
          type: 'object',
          properties: {
            context_uri: { type: 'string', description: 'Optional: Spotify URI (track, album, playlist) to play.' },
            device_id: { type: 'string' },
          },
        },
      },
      {
        name: 'pause_music',
        description: 'Pauses the current playback.',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'next_track',
        description: 'Skips to the next track.',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'previous_track',
        description: 'Skips to the previous track.',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'transfer_playback',
        description: 'Transfers playback to a new device.',
        inputSchema: {
          type: 'object',
          properties: {
            device_id: { type: 'string' },
          },
          required: ['device_id'],
        },
      },
    ],
  };
});

// --- Tool Handlers ---

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const spotify = await getSpotifyClient();

  try {
    switch (name) {
      case 'get_my_profile': {
        const profile = await handleSpotifyCall(() => spotify.getMe());
        return {
          content: [{ type: 'text', text: `Logged in as: ${profile.body.display_name} (ID: ${profile.body.id})` }],
        };
      }

      case 'list_my_playlists': {
        const { limit = 20 } = args as { limit?: number };
        const playlists = await handleSpotifyCall(() => spotify.getUserPlaylists({ limit }));
        const list = playlists.body.items
          .map((p) => `- ${p.name} (Tracks: ${p.tracks.total}) ID: ${p.id}`)
          .join('\n');
        return { content: [{ type: 'text', text: list || 'No playlists found.' }] };
      }

      case 'get_playlist_tracks': {
        const { playlist_id, limit = 20 } = args as { playlist_id: string; limit?: number };
        const tracks = await handleSpotifyCall(() => spotify.getPlaylistTracks(playlist_id, { limit }));
        const list = tracks.body.items
          .map((item) => {
            const track = item.track;
            if (!track) return null;
            const artists = track.artists.map((a) => a.name).join(', ');
            return `- ${track.name} by ${artists} (URI: ${track.uri})`;
          })
          .filter(Boolean)
          .join('\n');
        return { content: [{ type: 'text', text: list || 'No tracks found.' }] };
      }

      case 'create_playlist': {
        const { name, description, public: isPublic } = args as { name: string; description?: string; public?: boolean };
        const playlist = await handleSpotifyCall(() =>
          spotify.createPlaylist(name, { description, public: isPublic })
        );
        return { content: [{ type: 'text', text: `Created playlist '${name}' (ID: ${playlist.body.id})` }] };
      }

      case 'update_playlist': {
        const { playlist_id, name, description, public: isPublic } = args as {
          playlist_id: string;
          name?: string;
          description?: string;
          public?: boolean;
        };
        await handleSpotifyCall(() =>
          spotify.changePlaylistDetails(playlist_id, { name, description, public: isPublic })
        );
        return { content: [{ type: 'text', text: `Updated playlist ${playlist_id}.` }] };
      }

      case 'unfollow_playlist': {
        const { playlist_id } = args as { playlist_id: string };
        await handleSpotifyCall(() => spotify.unfollowPlaylist(playlist_id));
        return { content: [{ type: 'text', text: `Removed/Unfollowed playlist ${playlist_id}.` }] };
      }

      case 'add_track_to_playlist': {
        let { playlist_id, track_uri } = args as { playlist_id: string; track_uri?: string };
        if (!track_uri) {
          const playback = await handleSpotifyCall(() => spotify.getMyCurrentPlaybackState());
          if (!playback.body || !playback.body.item) {
            return { content: [{ type: 'text', text: 'Nothing currently playing and no track_uri provided.' }] };
          }
          track_uri = playback.body.item.uri;
        }
        await handleSpotifyCall(() => spotify.addTracksToPlaylist(playlist_id, [track_uri!]));
        return { content: [{ type: 'text', text: `Added track to playlist ${playlist_id}.` }] };
      }

      case 'remove_track_from_playlist': {
        const { playlist_id, track_uri } = args as { playlist_id: string; track_uri: string };
        await handleSpotifyCall(() => spotify.removeTracksFromPlaylist(playlist_id, [{ uri: track_uri }]));
        return { content: [{ type: 'text', text: `Removed track ${track_uri} from playlist ${playlist_id}.` }] };
      }

      case 'search_spotify': {
        const { query, type = 'track', limit = 5 } = args as { query: string; type?: any; limit?: number };
        const results = await handleSpotifyCall(() => spotify.search(query, [type], { limit }));
        let text = '';

        if (type === 'track' && results.body.tracks) {
          text = results.body.tracks.items
            .map((t) => `- [Track] ${t.name} by ${t.artists.map((a) => a.name).join(', ')} (URI: ${t.uri})`)
            .join('\n');
        } else if (type === 'album' && results.body.albums) {
          text = results.body.albums.items
            .map((a) => `- [Album] ${a.name} by ${a.artists.map((art) => art.name).join(', ')} (URI: ${a.uri})`)
            .join('\n');
        } else if (type === 'artist' && results.body.artists) {
          text = results.body.artists.items.map((art) => `- [Artist] ${art.name} (URI: ${art.uri})`).join('\n');
        } else if (type === 'playlist' && results.body.playlists) {
          text = results.body.playlists.items.map((p) => `- [Playlist] ${p.name} (URI: ${p.uri})`).join('\n');
        }

        return { content: [{ type: 'text', text: text || 'No results found.' }] };
      }

      case 'list_devices': {
        const devices = await handleSpotifyCall(() => spotify.getMyDevices());
        const list = devices.body.devices
          .map((d) => `- ${d.name} (${d.type}) ${d.is_active ? '[Active]' : ''} ID: ${d.id}`)
          .join('\n');
        return { content: [{ type: 'text', text: list || 'No devices found.' }] };
      }

      case 'get_current_playback': {
        const playback = await handleSpotifyCall(() => spotify.getMyCurrentPlaybackState());
        if (!playback.body || !playback.body.item) {
          return { content: [{ type: 'text', text: 'Nothing currently playing.' }] };
        }
        const item = playback.body.item as any;
        const status = playback.body.is_playing ? 'Playing' : 'Paused';
        return {
          content: [
            {
              type: 'text',
              text: `[${status}] ${item.name} by ${item.artists.map((a: any) => a.name).join(', ')}
Album: ${item.album.name}
Device: ${playback.body.device.name}`,
            },
          ],
        };
      }

      case 'play_music': {
        const { context_uri, device_id } = args as { context_uri?: string; device_id?: string };
        const options: any = { device_id };
        if (context_uri) {
          if (context_uri.includes(':track:')) {
            options.uris = [context_uri];
          } else {
            options.context_uri = context_uri;
          }
        }
        await handleSpotifyCall(() => spotify.play(options));
        return { content: [{ type: 'text', text: context_uri ? `Playing: ${context_uri}` : 'Resumed playback.' }] };
      }

      case 'pause_music': {
        await handleSpotifyCall(() => spotify.pause());
        return { content: [{ type: 'text', text: 'Playback paused.' }] };
      }

      case 'next_track': {
        await handleSpotifyCall(() => spotify.skipToNext());
        return { content: [{ type: 'text', text: 'Skipped to next track.' }] };
      }

      case 'previous_track': {
        await handleSpotifyCall(() => spotify.skipToPrevious());
        return { content: [{ type: 'text', text: 'Skipped to previous track.' }] };
      }

      case 'transfer_playback': {
        const { device_id } = args as { device_id: string };
        await handleSpotifyCall(() => spotify.transferMyPlayback([device_id], { play: true }));
        return { content: [{ type: 'text', text: `Playback transferred to device ${device_id}.` }] };
      }

      default:
        throw new Error(`Tool not found: ${name}`);
    }
  } catch (error: any) {
    return {
      content: [{ type: 'text', text: `Error: ${error.message || String(error)}` }],
      isError: true,
    };
  }
});

// --- Server Start ---

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Spotify MCP Server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error in main():', error);
  process.exit(1);
});

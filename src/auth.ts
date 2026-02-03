import SpotifyWebApi from 'spotify-web-api-node';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { exec } from 'node:child_process';
import { URL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_PATH = path.join(__dirname, '../../.spotify_cache_ts');
const ENV_PATH = path.join(__dirname, '../../.env');

dotenv.config({ path: ENV_PATH });

export const SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'playlist-read-private',
  'playlist-modify-public',
  'playlist-modify-private',
  'user-read-private',
  'user-read-email'
];

// Helper to open URL in browser
const openBrowser = (url: string) => {
  const start = (process.platform == 'darwin' ? 'open' : process.platform == 'win32' ? 'start' : 'xdg-open');
  exec(`${start} "${url}"`);
};

async function startAuthFlow(spotifyApi: SpotifyWebApi): Promise<void> {
  return new Promise((resolve, reject) => {
    const redirectUri = process.env.SPOTIPY_REDIRECT_URI;
    if (!redirectUri) return reject(new Error('SPOTIPY_REDIRECT_URI not set'));

    const redirectUrlObj = new URL(redirectUri);
    const port = parseInt(redirectUrlObj.port) || 8888; // Default to 8888 if no port
    const callbackPath = redirectUrlObj.pathname;

    const server = http.createServer(async (req, res) => {
      const reqUrl = new URL(req.url || '', `http://${req.headers.host}`);
      
      if (reqUrl.pathname === callbackPath) {
        const code = reqUrl.searchParams.get('code');
        
        if (code) {
          try {
            const data = await spotifyApi.authorizationCodeGrant(code);
            const { access_token, refresh_token } = data.body;
            
            spotifyApi.setAccessToken(access_token);
            spotifyApi.setRefreshToken(refresh_token);
            saveTokens(access_token, refresh_token);

            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end('<h1>Authentication successful! You can close this window.</h1>');
            
            server.close();
            resolve();
          } catch (err) {
            res.writeHead(500);
            res.end('Error authenticating.');
            reject(err);
            server.close();
          }
        }
      }
    });

    server.listen(port, () => {
      const authorizeURL = spotifyApi.createAuthorizeURL(SCOPES, 'state');
      console.error(`Please log in via the browser: ${authorizeURL}`);
      openBrowser(authorizeURL);
    });
  });
}

export async function getSpotifyClient(): Promise<SpotifyWebApi> {
  const clientId = process.env.SPOTIPY_CLIENT_ID;
  const clientSecret = process.env.SPOTIPY_CLIENT_SECRET;
  const redirectUri = process.env.SPOTIPY_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error('Missing Spotify credentials in .env (SPOTIPY_CLIENT_ID, SPOTIPY_CLIENT_SECRET, SPOTIPY_REDIRECT_URI)');
  }

  const spotifyApi = new SpotifyWebApi({
    clientId,
    clientSecret,
    redirectUri,
  });

  // Try to load cached tokens
  let hasValidToken = false;
  if (fs.existsSync(CACHE_PATH)) {
    try {
      const cache = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf-8'));
      if (cache.access_token) {
        spotifyApi.setAccessToken(cache.access_token);
        if (cache.refresh_token) spotifyApi.setRefreshToken(cache.refresh_token);
        hasValidToken = true;
      }
      
      // Try refresh if we have a token (optimistic)
      if (cache.refresh_token) {
         try {
            const data = await spotifyApi.refreshAccessToken();
            const newAccessToken = data.body['access_token'];
            spotifyApi.setAccessToken(newAccessToken);
            saveTokens(newAccessToken, cache.refresh_token);
            hasValidToken = true;
         } catch(err) {
             console.error("Refresh failed, triggering re-auth");
             hasValidToken = false;
         }
      }

    } catch (err) {
      console.error('Error reading cache file:', err);
    }
  }

  if (!hasValidToken) {
    await startAuthFlow(spotifyApi);
  }

  return spotifyApi;
}

export function saveTokens(accessToken: string, refreshToken?: string) {
  const currentCache = fs.existsSync(CACHE_PATH) 
    ? JSON.parse(fs.readFileSync(CACHE_PATH, 'utf-8'))
    : {};

  const newCache = {
    ...currentCache,
    access_token: accessToken,
    ...(refreshToken ? { refresh_token: refreshToken } : {}),
    updated_at: new Date().toISOString()
  };

  fs.writeFileSync(CACHE_PATH, JSON.stringify(newCache, null, 2));
}

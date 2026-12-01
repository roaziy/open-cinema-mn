import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { notFound } from '../lib/errors';

/** A YouTube video id, as the TMDB import checks it. Strict: it goes into the page as is. */
const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;

/**
 * The page the app's movie banner loads to play a trailer silently behind its key art.
 *
 * YouTube refuses an embed that does not say which site embeds it (player error 153), and the
 * app's WebView loading YouTube directly sends no referrer. Served from here, the player sits in
 * a page with this API's origin and sends it. The page tells the app "show" once two seconds have
 * really played and "hide" just before the end, through the WebView's postMessage bridge.
 */
function page(id: string, nonce: string): string {
  return `<!doctype html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#000}#p{position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none}</style>
</head><body>
<div id="p"></div>
<script nonce="${nonce}">
var post=function(m){if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(m)};
var shown=false,done=false,tick=null;
window.onYouTubeIframeAPIReady=function(){
  new YT.Player('p',{
    host:'https://www.youtube-nocookie.com',
    videoId:'${id}',
    playerVars:{autoplay:1,mute:1,playsinline:1,controls:0,rel:0,iv_load_policy:3,disablekb:1,fs:0},
    events:{
      onReady:function(e){e.target.mute();e.target.playVideo();},
      onStateChange:function(e){
        if(e.data===1&&!tick){tick=setInterval(function(){
          var t=e.target.getCurrentTime(),d=e.target.getDuration();
          if(!shown&&t>=2){shown=true;post('show');}
          if(!done&&d>0&&d-t<1.5){done=true;clearInterval(tick);post('hide');}
        },250);}
        if(e.data===0&&!done){done=true;post('hide');}
      },
      onError:function(){post('error');}
    }
  });
};
</script>
<!-- No integrity hash: YouTube changes this loader without notice. The CSP keeps scripts to its hosts. -->
<script nonce="${nonce}" src="https://www.youtube.com/iframe_api"></script>
</body></html>`;
}

export function createTrailerRouter(): Router {
  const r = Router();
  r.get('/trailer/:id', (req, res) => {
    const id = req.params.id;
    if (!YOUTUBE_ID.test(id)) throw notFound();
    const nonce = randomBytes(16).toString('base64');
    res
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        // Replaces the API's default policy: this page runs YouTube's player and nothing else.
        'Content-Security-Policy': [
          "default-src 'none'",
          `script-src 'nonce-${nonce}' https://www.youtube.com https://s.ytimg.com`,
          'frame-src https://www.youtube-nocookie.com https://www.youtube.com',
          "style-src 'unsafe-inline'",
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; '),
        // The API's default (no-referrer) is what YouTube rejects; send our origin, nothing more.
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cache-Control': 'public, max-age=3600',
      })
      .send(page(id, nonce));
  });
  return r;
}

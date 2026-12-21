(()=>{if(!/(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname)||window.__babelYT)return;window.__babelYT=1;
const KEYS=['adPlacements','adSlots','playerAds','adBreakHeartbeatParams','adSlotRenderer'];
const prune=(o,d=0)=>{if(!o||typeof o!=='object'||d>6)return o;for(const k of KEYS)if(k in o)delete o[k];
 if(o.playerResponse)prune(o.playerResponse,d+1);if(Array.isArray(o))o.forEach(x=>prune(x,d+1));
 else if(o.contents||o.onResponseReceivedActions||o.onResponseReceivedEndpoints)strip(o);return o};
const strip=(o)=>{try{const walk=(x,d)=>{if(!x||typeof x!=='object'||d>14)return;if(Array.isArray(x)){for(let i=x.length-1;i>=0;i--){const y=x[i];
 if(y&&typeof y==='object'&&(y.adSlotRenderer||(y.richItemRenderer&&y.richItemRenderer.content&&y.richItemRenderer.content.adSlotRenderer)||y.promotedSparklesWebRenderer||y.compactPromotedVideoRenderer))x.splice(i,1);else walk(y,d+1)}}
 else for(const k in x)walk(x[k],d+1)};walk(o,0)}catch(e){}};
const P=JSON.parse;JSON.parse=function(){const r=P.apply(this,arguments);try{if(r&&typeof r==='object'&&(r.adPlacements||r.playerAds||r.adSlots||r.playerResponse||r.contents))prune(r)}catch(e){}return r};
for(const name of ['ytInitialPlayerResponse','ytInitialData']){let v;try{Object.defineProperty(window,name,{configurable:true,get(){return v},set(x){v=prune(x)}})}catch(e){}}
const F=window.fetch;window.fetch=async function(input,init){const res=await F.apply(this,arguments);try{const u=typeof input==='string'?input:(input&&input.url)||'';
 if(/\/youtubei\/v1\/(player|next|browse|search|reel)/.test(u)){const t=await res.clone().text();const j=prune(P(t));
 return new Response(JSON.stringify(j),{status:res.status,statusText:res.statusText,headers:res.headers})}}catch(e){}return res};
const css=document.createElement('style');css.textContent=`ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-promoted-sparkles-web-renderer,ytd-promoted-video-renderer,ytd-banner-promo-renderer,ytd-statement-banner-renderer,ytd-display-ad-renderer,ytd-companion-slot-renderer,ytd-action-companion-ad-renderer,ytd-player-legacy-desktop-watch-ads-renderer,#player-ads,#masthead-ad,.ytp-ad-overlay-container,.ytp-ad-image-overlay,.ytp-featured-product,ytd-rich-item-renderer:has(ytd-ad-slot-renderer),ytd-rich-section-renderer:has(ytd-statement-banner-renderer),ytm-promoted-sparkles-web-renderer,ytm-companion-ad-renderer,ytm-promoted-video-renderer,ad-slot-renderer,ytm-rich-item-renderer:has(ad-slot-renderer),tp-yt-paper-dialog:has(ytd-enforcement-message-view-model),ytd-enforcement-message-view-model{display:none!important}`;
const put=()=>{if(!css.isConnected)(document.head||document.documentElement).appendChild(css)};put();document.addEventListener('DOMContentLoaded',put);
setInterval(()=>{put();const p=document.querySelector('.html5-video-player');const v=document.querySelector('video');
 if(p&&v&&(p.classList.contains('ad-showing')||p.classList.contains('ad-interrupting'))){v.muted=true;try{v.playbackRate=16}catch(e){}if(isFinite(v.duration)&&v.duration>0)v.currentTime=v.duration-0.05}
 else if(v&&v.playbackRate===16){v.playbackRate=1;v.muted=false}
 document.querySelectorAll('.ytp-ad-skip-button,.ytp-ad-skip-button-modern,.ytp-skip-ad-button,.ytp-ad-skip-button-slot button,.ytm-skip-ad-button,button[class*=skip-ad]').forEach(b=>b.click());
 const nag=document.querySelector('ytd-enforcement-message-view-model');if(nag){const d=nag.closest('tp-yt-paper-dialog');if(d)d.remove();document.querySelector('tp-yt-iron-overlay-backdrop')?.remove();if(v&&v.paused&&!v.ended)v.play().catch(()=>{})}
},300)})();
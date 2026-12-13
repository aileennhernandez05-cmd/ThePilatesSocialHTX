const origin='https://pilatessocialhtx.com'
const brand='The Pilates Social HTX'
const pages={
 '/':['Houston Mat Pilates Pop-Ups', 'Join The Pilates Social HTX for mat Pilates pop-ups in Houston. Come solo or bring a friend, meet local vendors and stay to chat after class.'],
 '/events':['Houston Pilates Events & First Visit Guide','Find the next Houston mat Pilates social, what to bring, how to get tickets and what to expect if you come alone.'],
 '/events/mats-and-mistletoe':['Mats & Mistletoe at Forme HTX','See photos from our first Houston Pilates pop-up on December 12, 2026, with Veronica, local vendors and friends at Forme HTX.'],
 '/vendors':['Houston Pop-Up Vendor Applications','Apply to bring your Houston brand to a Pilates Social pop-up or request a website feature. Applications are free and reviewed by the hosts.']
}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const absolute=p=>origin+p
export function discovery(path){
 if(path==='/robots.txt')return new Response('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: '+origin+'/sitemap.xml\n',{headers:{'Content-Type':'text/plain; charset=utf-8'}})
 if(path==='/sitemap.xml')return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Object.keys(pages).map(p=>'<url><loc>'+absolute(p)+'</loc></url>').join('')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8'}})
}
export function metadata(path){
 const [name,description]=pages[path],title=name+' | '+brand
 const url=absolute(path),img=absolute(path==='/vendors'?'/december/bloom.jpg':'/december/welcome.webp')
 const org=origin+'/#organization',site=origin+'/#website'
 const graph=[{'@type':'Organization','@id':org,name:brand,url:origin+'/',logo:absolute('/logo.svg'),areaServed:{'@type':'City',name:'Houston, Texas'},sameAs:['https://www.instagram.com/thepilatessocialhtx/','https://www.tiktok.com/@thepilatessocialhtx']},
 {'@type':'WebSite','@id':site,url:origin+'/',name:brand,publisher:{'@id':org}},
 {'@type':'WebPage','@id':url+'#page',url,name:title,description,inLanguage:'en-US',isPartOf:{'@id':site},about:{'@id':org}}]
 return `<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}"><meta property="og:type" content="website"><meta property="og:site_name" content="${brand}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${img}"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':graph})}</script>`
}
export function decorate(html,path){
 if(!Object.hasOwn(pages,path))return html
 return html.replace(/<title>.*?<\/title>/i,'').replace(/<meta name="description"[^>]*>/i,'').replace('</head>',metadata(path)+'</head>')
}
export function guide(path,event){
 const recap=path==='/events/mats-and-mistletoe'
 const day=event?.date?new Date(event.date+'T12:00:00Z').toLocaleDateString('en-US',{dateStyle:'long',timeZone:'UTC'}):event?.when
 const active=event&&event.window!=='ended'
 const body=recap?`<p class="tag">December 12, 2026 · Forme HTX</p>
 <h1>Mats &amp; Mistletoe</h1>
 <p>Our first Houston Social started on the mat with Veronica. After class, we browsed the vendor tables and took photos together.</p>
 <img class="photo" src="/december/welcome.webp" alt="The welcome display at Mats and Mistletoe">
 <h2>From our first pop-up</h2><p>One detail we loved? The rows of colorful grip socks at boldBLOOM’s table. See the table up close below.</p>
 <img class="photo" src="/december/bloom.jpg" alt="Grip socks and patterned towels at the boldBLOOM table" loading="lazy">
 <a href="/#mistletoe">See the film and photos</a><a class="primary" href="/events">Find the next Social</a>`:
 `<p class="tag">The Pilates Social HTX</p><h1>Houston Pilates events</h1>
 <p>We host mat Pilates pop-ups in Houston, Texas. Come on your own or with a friend for a guided class, then stay to meet the girls and shop local brands.</p>
 <section><p class="tag">${active?'Next Social':'Event news'}</p>
 <h2>${active?esc(event.title):'More dates coming soon'}</h2>
 <p>${active?[day,event.venue||'Houston'].filter(Boolean).map(esc).join(' · '):'Follow us for our next Houston pop-up.'}</p>
 ${active&&event.mode==='live'?`<p>$${((event.price+event.fee)/100).toFixed(2)} per person including fees</p><a class="primary" href="/tickets">Check availability</a>`:'<a class="primary" href="https://www.instagram.com/thepilatessocialhtx/">Follow for ticket updates</a>'}</section>
 <h2>Your first visit</h2>
 <h3>Can I come alone?</h3><p>Yes. Introduce yourself to the hosts when you arrive. We leave time after class to chat and take photos.</p>
 <h3>What should I bring?</h3><p>Bring your own mat and your ticket. This is a mat Pilates class, so you won’t need a reformer.</p>
 <h3>Where is the pop-up?</h3><p>We meet at venues around Houston. Guests get the street address privately in their confirmation email after purchase.</p>
 <h3>How do I book with friends?</h3><p>When tickets open, choose the same class time and a ticket for each person. Spots are limited. No ticket = no spot.</p>
 <a href="/events/mats-and-mistletoe">Inside our first Social · Forme HTX</a><a href="/vendors">Apply as a vendor</a><a href="/#ideas">Suggest a theme</a>`
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${metadata(path)}
 <link rel="stylesheet" href="/guest.css"><link rel="icon" href="/logo.svg?v=clear1">
 <style>body{padding:36px 20px 70px}main{max-width:590px}h2{font:40px/1.05 House;letter-spacing:-.04em;margin:32px 0 14px}h3{font-size:17px;margin:24px 0 5px}p{margin:0 auto 18px;max-width:46ch}.tag{text-transform:uppercase;letter-spacing:.16em;font-size:11px;margin:22px 0 10px}section{background:#fff9f8;border-radius:26px;padding:12px 24px 18px;margin:32px 0}section h2{margin:14px 0}.photo{width:100%;max-height:62vh;object-fit:cover;border-radius:22px}.home{display:inline-block;background:none;border:none;width:auto;margin:0}</style>
 </head><body><main><a class="home" href="/"><img src="/ps.svg" alt="The Pilates Social HTX home"></a>${body}<a class="home" href="/">Back to The Pilates Social</a></main></body></html>`
}

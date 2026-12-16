import {homeQuestions,contact,intro,visit,partners,recap as memories,about,markdown} from './answers.mjs'
const origin='https://pilatessocialhtx.com'
const brand='The Pilates Social HTX'
const pages={
 '/':['Houston Mat Pilates Pop-Ups', 'Join The Pilates Social HTX for mat Pilates pop-ups in Houston. Come solo or bring a friend, meet local vendors and stay to chat after class.'],
 '/events':['Houston Pilates Events & Tickets','Find the next Houston mat Pilates social, what to bring, how to get tickets and what to expect if you come alone to your first Social.'],
 '/events/mats-and-mistletoe':['Mats & Mistletoe at Forme HTX','See photos from our first Houston Pilates pop-up on December 12, 2026, with Veronica, local vendors and friends at Forme HTX.'],
 '/vendors':['Houston Pilates Pop-Up Vendors','Learn how Houston brands can join a Pilates Social pop-up, what to bring for your vendor table and how the hosts review applications.'],
 '/about':['Meet Our Houston Pilates Hosts','Meet Aileen and Annalie, the sisters behind The Pilates Social HTX. Learn how our Houston mat Pilates pop-ups started and suggest a theme.'],
 '/contact':['Contact The Pilates Social HTX | Houston Event Help','Message our Houston hosts about a Pilates ticket, a venue question or a collaboration. Find help with a missing confirmation or suggest a theme.']
}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const absolute=p=>origin+p
// First public source release of this edition of the guides, independent of event dates.
// Keep this fixed when editing. Advance only the revision date on substantive changes.
const published='2026-12-13'
const edited='2026-12-15'
const mdPath=path=>path==='/'?'/index.md':path+'.md'
const links=Object.entries(pages).map(([path,[name]])=>'- ['+name+']('+absolute(path)+')').join('\n')
export const publicPage=path=>Object.hasOwn(pages,path)
export const markdownTarget=path=>Object.keys(pages).find(key=>mdPath(key)===path)
export function pageMarkdown(path,event,closed){
 return '# '+pages[path][0]+' | '+brand+'\n\n'+markdown(path,event,closed)+'\n\n## Explore\n\n'+links+'\n\n[Instagram](https://www.instagram.com/thepilatessocialhtx/)\n'
}
export function discovery(path){
 if(path==='/llms.txt')return new Response('# '+brand+'\n\n> '+intro+'\n\n## Public pages\n\n'+links+'\n',{headers:{'Content-Type':'text/plain; charset=utf-8'}})

 if(path==='/robots.txt')return new Response('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: '+origin+'/sitemap.xml\n',{headers:{'Content-Type':'text/plain; charset=utf-8'}})
 if(path==='/sitemap.xml')return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Object.keys(pages).map(p=>'<url><loc>'+absolute(p)+'</loc><lastmod>'+edited+'</lastmod></url>').join('')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8'}})
}
export function metadata(path,closed=false,event){
 const night=event?.candlelight
 const [name,summary]=pages[path],title=path==='/contact'?name:name+' | '+brand
 const description=night?'Candlelight with a View · Friday, January 22, 2027 at 7 PM at Forme HTX in Houston. Mat Pilates to Drake × Rihanna. Bring your own mat.':path==='/vendors'&&closed?'Houston vendor applications are currently closed. See how to prepare your pop-up table and what to include when applications reopen.':summary
 const url=absolute(path),img=absolute(night?'/candlelight.webp':path==='/vendors'?'/december/bloom.jpg':'/december/welcome.webp')
 const org=origin+'/#organization',site=origin+'/#website'
 const imageAlt=night?'Candlelight and a Pilates mat against a nighttime skyline':path==='/vendors'?'Grip socks and towels at the boldBLOOM table':'Welcome display at Mats & Mistletoe in Houston'
 const hosts=[['Aileen','Owner and lead host'],['Annalie','Co-host']].map(([name,jobTitle])=>({
  '@type':'Person','@id':absolute('/about#'+name.toLowerCase()),name,jobTitle,url:absolute('/about'),affiliation:{'@id':org}
 }))
 const graph=[{'@type':'Organization','@id':org,name:brand,url:origin+'/',description:intro,logo:absolute('/logo.svg'),areaServed:{'@type':'City',name:'Houston, Texas'},sameAs:['https://www.instagram.com/thepilatessocialhtx/','https://www.tiktok.com/@thepilatessocialhtx']},
 {'@type':'WebSite','@id':site,url:origin+'/',name:brand,publisher:{'@id':org}},
 {'@type':'WebPage','@id':url+'#page',url,name:title,description,datePublished:published,dateModified:edited,author:{'@id':org},publisher:{'@id':org},inLanguage:'en-US',isPartOf:{'@id':site},about:{'@id':org}}]
 graph[0].member=hosts.map(h=>({'@id':h['@id']}))
 graph[0].contactPoint={'@type':'ContactPoint',contactType:'Event inquiries',url:absolute('/contact')}
 graph[2].image=img
 graph.push(...hosts)
 if(night&&path==='/events')graph.push({'@type':'Event',name:event.title,startDate:'2027-01-22T19:00:00-06:00',location:{'@type':'Place',name:event.venue,address:{'@type':'PostalAddress',addressLocality:'Houston',addressRegion:'TX',addressCountry:'US'}},organizer:{'@id':org},description,image:img,url})
 if(path==='/contact')graph[2]['@type']='ContactPage'
 if(path!=='/'){
  const trail=['/',...(path.startsWith('/events/')?['/events']:[]),path]
  graph[2].breadcrumb={'@id':url+'#breadcrumbs'}
  graph.push({'@type':'BreadcrumbList','@id':url+'#breadcrumbs',itemListElement:trail.map((key,i)=>({'@type':'ListItem',position:i+1,name:key==='/'?brand:pages[key][0],item:absolute(key)}))})
 }
 if(path==='/about')graph[2]['@type']='AboutPage'
 if(path==='/')graph.push({'@type':'Service','@id':origin+'/#mat-pilates',serviceType:'Mat Pilates pop-ups',name:'Houston mat Pilates pop-ups',url:origin+'/events',description:intro,areaServed:{'@type':'City',name:'Houston, Texas'},provider:{'@id':org}})
 if(path==='/events/mats-and-mistletoe'){
  graph[2]['@type']='ImageGallery'
  const photos=[[img,imageAlt],[absolute('/december/bloom.jpg'),'Grip socks and patterned towels at the boldBLOOM table']]
  graph[2].mainEntity={
   '@type':'ItemList',numberOfItems:photos.length,
   itemListElement:photos.map(([contentUrl,caption],i)=>({'@type':'ListItem',position:i+1,item:{'@type':'ImageObject',contentUrl,caption}}))
  }
 }
 const questions={
  '/':['details',homeQuestions],
  '/events':['first-visit',visit],'/vendors':['before-you-apply',partners],
  '/contact':['contact-help',contact],'/about':['our-story',about.filter(([q])=>q.endsWith('?'))]
 }[path]
 if(questions){
  const [id,rows]=questions
  graph.push({'@type':'FAQPage','@id':url+'#'+id,isPartOf:{'@id':url+'#page'},mainEntity:rows.map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))})
 }
 return `<meta name="author" content="${brand}"><link rel="alternate" type="text/markdown" href="${mdPath(path)}"><title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}"><meta property="og:type" content="website"><meta property="og:site_name" content="${brand}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${img}"><meta property="og:image:alt" content="${esc(imageAlt)}"><meta name="twitter:image:alt" content="${esc(imageAlt)}"><meta property="og:locale" content="en_US"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${img}"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':graph})}</script>`
}
const byline=`<footer class="credit"><address><a href="/about">Aileen, lead host &amp; Annalie, co-host</a><br><a href="/contact">Contact our hosts</a> · Updated <time datetime="${edited}">December 15, 2026</time></address></footer>`
const creditStyle='<style>.credit{font:13px/1.8 Text,sans-serif;margin:32px auto 0}.credit address{font-style:normal}.credit a{display:inline;background:none;border:0;padding:0;margin:0;color:inherit;text-decoration:underline;text-underline-offset:3px;font:inherit}</style>'
const answers=rows=>rows.map(([q,a])=>`<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')
export function decorate(html,path,closed=false,event){
 if(path==='/'&&event?.dm)html=html.replace('href="/tickets">View tickets</a>', 'href="https://ig.me/m/thepilatessocialhtx">DM us for a ticket</a>')
 if(path==='/'&&event&&!event.candlelight){
  html=html.replace('class="night"','').replace('#101015','#fbe1e5')
   .replace(/<div id="sky"[\s\S]*?<div id="cinema"/,'<div id="sky"></div><div id="nightCopy"></div><div id="cinema"')
   .replace('Message <a href="https://www.instagram.com/thepilatessocialhtx/">@thepilatessocialhtx</a> for a ticket.','Check the ticket page for availability.')
   .replaceAll('Candlelight with a View',()=>esc(event.title))
   .replaceAll('Candlelight <i>with a View</i>',()=>esc(event.title))
   .replaceAll('January 22 · 7 PM · Forme HTX','Houston · Mat Pilates')
   .replaceAll('Friday, January 22 · 7 PM · Forme HTX, Houston.','See the event guide.')
   .replace('on January 22 at 7 PM?', 'in Houston?')
   .replace('Drake × Rihanna all night. Bring your own mat.','Bring your own mat.')
 }
 if(!Object.hasOwn(pages,path))return html
 if(closed){
  html=html.replace(/<button [^>]*id="apply"[^>]*>[^<]*<\/button>/,'<button id="apply" hidden disabled>Applications closed</button>'+(path==='/'?'<a class="pill" style="margin:24px auto 0;padding:0 24px" href="/vendors">Vendor guide</a>':'<p>Vendor applications are closed for now.</p><a class="primary" href="https://www.instagram.com/thepilatessocialhtx/">Follow us for openings</a>'))
   .replace('Bring your brand to our next pop-up or apply for a feature on our site.', 'Vendor applications are closed for now. See how to get ready for our next Houston pop-up.')
   .replace('Apply for free to join','Learn how to join')
   .replace('Already approved? Open the private booking link from your host to reserve your spot.', 'Have a question about an invitation? Contact your host.')
 }
 if(path==='/vendors'){
  html=html.replace('</form></section>',`</form><section class="partnerGuide"><h2 id="before-you-apply">Before you apply</h2>${answers(partners)}<nav><a href="/events/mats-and-mistletoe">See our first pop-up</a><a href="/events">Houston event guide</a><a href="/about">Meet the hosts</a></nav></section></section>`)
   .replace('</main>',byline+'</main>').replace('</head>',creditStyle+'<style>.partnerGuide{text-align:left;margin-top:32px}.partnerGuide h2{font:36px House}.partnerGuide summary{padding:16px 0;cursor:pointer}.partnerGuide details{border-top:1px solid #57122926}.partnerGuide nav{text-align:center}</style></head>')
 }
 return html.replace(/<title>.*?<\/title>/i,'').replace(/<meta name="description"[^>]*>/i,'').replace('</head>',metadata(path,closed,event)+'</head>')
}
export function guide(path,event){
 const recap=path==='/events/mats-and-mistletoe'
 const day=event?.date?new Date(event.date+'T12:00:00Z').toLocaleDateString('en-US',{dateStyle:'long',timeZone:'UTC'}):event?.when
 const active=event&&event.window!=='ended'
 const story=(rows,i)=>`<h2>${rows[i][0]}</h2><p>${rows[i][1]}</p>`
 const body=path==='/contact'?`<p class="tag">The Pilates Social HTX</p><h1 id="contact-help">${contact[0][0]}</h1><p>${contact[0][1]}</p><a class="primary" href="https://www.instagram.com/thepilatessocialhtx/">Message us on Instagram</a>
 ${story(contact,1)}${story(contact,2)}<a href="/events">Plan your first visit</a>
 ${story(contact,3)}<a href="/vendors">Vendor guide</a>
 ${story(contact,4)}<nav><a href="/#ideas">Write a note</a><a href="/about">Meet the sisters</a></nav>`:
 path==='/about'?`<p class="tag">Houston, Texas</p><h1 id="our-story">${about[0][0]}</h1>
 <p>${about[0][1]}</p>${story(about,1)}${story(about,2)}
 <a href="/events/mats-and-mistletoe">See Mats &amp; Mistletoe</a>
 ${story(about,3)}${story(about,4)}<a href="/#ideas">Leave a note</a><nav><a class="primary" href="/events">Plan your first visit</a><a href="/vendors">Partner with us</a></nav>`:
 recap?`<p class="tag">December 12, 2026 · Forme HTX</p>
 <h1>Mats &amp; Mistletoe</h1><p>${memories[0][1]}</p>
 <img class="photo" src="/december/welcome.webp" alt="The welcome display at Mats and Mistletoe">
 ${story(memories,1)}${story(memories,2)}
 <img class="photo" src="/december/bloom.jpg" alt="Grip socks and patterned towels at the boldBLOOM table" loading="lazy">
 <a href="/#mistletoe">See the film and photos</a>${story(memories,3)}${story(memories,4)}
 <nav><a class="primary" href="/events">Find the next Social</a><a href="/vendors">Vendor guide</a><a href="/#ideas">Suggest a theme</a></nav>`:
 `<p class="tag">The Pilates Social HTX</p><h1>Houston Pilates events</h1>
 <p>We host mat Pilates pop-ups in Houston, Texas. Come on your own or with a friend for a guided class, then stay to meet the girls and shop local brands.</p>
 <section><p class="tag">${active?'Next Social':'Event news'}</p>
 <h2>${active?esc(event.title):'More dates coming soon'}</h2>
 <p>${active?[day,event.candlelight?'7 PM CT':'',event.venue||'Houston'].filter(Boolean).map(esc).join(' · '):'Follow us for our next Houston pop-up.'}</p>
 ${event?.candlelight?'<p>Drake × Rihanna all night. Bring your own mat.</p>':''}
 ${event?.dm?'<a class="primary" href="/tickets">DM ticket info</a>':active&&event.mode==='live'?`<p>$${((event.price+event.fee)/100).toFixed(2)} per person including fees</p><a class="primary" href="/tickets">Check availability</a>`:'<a class="primary" href="https://www.instagram.com/thepilatessocialhtx/">Follow for ticket updates</a>'}</section>
 ${event?.candlelight?'<p class="tag">February</p><h2>Galentine and Mimosas</h2><p>Date and tickets coming soon.</p>':''}
 <h2 id="first-visit">Your first visit</h2>
 ${visit.map(([q,a])=>`<h3>${q}</h3><p>${a}</p>`).join('')}
 <nav><a href="/events/mats-and-mistletoe">Inside our first Social · Forme HTX</a><a href="/vendors">Vendor guide</a><a href="/#ideas">Suggest a theme</a></nav>`
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${metadata(path,false,event)}
 <link rel="stylesheet" href="/guest.css"><link rel="icon" href="/logo.svg?v=clear1">
 <style>body{padding:36px 20px 70px}main{max-width:590px}h2{font:40px/1.05 House;letter-spacing:-.04em;margin:32px 0 14px}h3{font-size:17px;margin:24px 0 5px}p{margin:0 auto 18px;max-width:46ch}.tag{text-transform:uppercase;letter-spacing:.16em;font-size:11px;margin:22px 0 10px}section{background:#fff9f8;border-radius:26px;padding:12px 24px 18px;margin:32px 0}section h2{margin:14px 0}.photo{width:100%;max-height:62vh;object-fit:cover;border-radius:22px}.home{display:inline-block;background:none;border:none;width:auto;margin:0}</style>
 ${creditStyle}</head><body><main><a class="home" href="/"><img src="/ps.svg" alt="The Pilates Social HTX home"></a>${body}<a class="home" href="/">Back to The Pilates Social</a>${byline}</main></body></html>`
}

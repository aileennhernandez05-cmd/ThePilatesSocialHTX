export default `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><title>Studio · The Pilates Social</title><link rel="icon" href="/logo.svg?v=clear1"><style>
@font-face{font-family:House;src:url(/serif.ttf)}@font-face{font-family:Text;src:url(/sans.ttf)}
*{box-sizing:border-box}body{margin:0;background:#fff9f8;color:#481322;font:15px/1.5 Text,Arial,sans-serif;--line:#ecdcd7;--red:#571229}button,input,select{font:inherit;color:inherit}button,a{cursor:pointer;color:inherit}button{min-height:44px;padding:9px 16px;border:0;background:none}a{text-underline-offset:4px}button:disabled{opacity:.5;cursor:wait}
header,main{width:min(92%,950px);margin:auto}header,.row,nav,.actions{display:flex;align-items:center;justify-content:space-between;gap:14px}header{padding:24px 0;border-bottom:1px solid var(--line);font-size:13px}header img{width:46px}header strong{font:26px House;letter-spacing:-1px}header a{text-decoration:none}
nav{justify-content:start;gap:30px;margin:20px 0}nav button{padding:10px 0;border-bottom:2px solid transparent}nav [aria-pressed=true]{border-color:var(--red)}#count{background:#f4d2d5;padding:2px 8px;border-radius:20px;font-size:12px}
h1,h2,h3,p{margin:0}h1,h2,h3{font:normal clamp(38px,5vw,58px)/1.05 House,Georgia;letter-spacing:-.045em}h2{font-size:39px}h3{font-size:30px}small,.note{color:#79555a;font-size:13px}.eyebrow{font-size:10px;letter-spacing:.15em;text-transform:uppercase;color:#8c3750}
.hero{background:linear-gradient(110deg,#fff0ed,#f6d1da);padding:28px 34px;display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:26px;border-radius:17px;overflow:hidden}
.hero img{width:25%;max-height:158px;object-fit:contain;filter:drop-shadow(3px 9px 7px #6108271a)}.hero h1{margin:10px 0 6px}.hero button{padding:0;text-decoration:underline;text-underline-offset:5px;font-size:14px}
.primary,.quiet{border-radius:30px;padding:12px 21px;font-size:14px;transition:background .25s}.primary{background:var(--red);color:white}.primary:hover{background:#92233f}.quiet{background:#f5e8e4}.quiet:hover{background:#efd4d2}
.toolbar{margin:20px 0}.toolbar input{flex:1;min-width:0}.toolbar select{max-width:44%}input,select{background:#fff;border:1px solid #e1ceca;border-radius:10px;padding:11px;width:100%;height:47px;font-size:16px}label{display:grid;gap:5px;font-size:13px;min-width:0}
.record{border-top:1px solid var(--line);padding:20px 0}.record button{flex:none}.record div,.hero div{min-width:0;overflow-wrap:anywhere}.empty{text-align:center;padding:42px 12px;border-block:1px solid var(--line)}.empty p{margin-top:10px}
#events>p{margin:14px 0 30px}main{padding-bottom:50px}dialog{margin:auto;border:none;border-radius:20px;width:min(540px,100vw);max-width:none;max-height:95dvh;background:#fff9f8;color:inherit;padding:28px;overscroll-behavior:contain}
dialog::backdrop{background:#33101d55;backdrop-filter:blur(8px)}body:has(dialog[open]){overflow:hidden}
dialog h2{overflow-wrap:anywhere}dialog h3{margin:20px 0 10px}.x{font-size:24px;padding:0;width:44px;flex:none}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.full{grid-column:1/-1}.grid+.note,form>.note{margin-top:10px}
.session{display:grid;grid-template-columns:1.5fr 1fr 1fr auto;gap:7px;margin:12px 0;align-items:end}.session button{padding:0 6px;font-size:22px}.session input{padding:6px;min-width:0}
#addSlot{padding:0;text-decoration:underline;text-underline-offset:4px}.actions{position:sticky;bottom:-28px;background:#fff9f8;padding:16px 0;margin-top:14px;border-top:1px solid var(--line);flex-wrap:wrap}.actions button{flex:1}.error{color:#961537}.actions .error{width:100%}.error:empty{display:none}
#vendorInfo p{margin:14px 0;white-space:pre-wrap;overflow-wrap:anywhere}#vendorInfo small{display:block;margin-top:18px}#vendorInfo a{overflow-wrap:anywhere}
#status{margin:10px 0}#status:not(:empty){padding:10px;background:#fae7e1;border-radius:8px}#status button{min-height:0;text-decoration:underline}
@media(max-width:620px){header,main{width:90%}header{padding:16px 0}header strong{font-size:21px}header img{width:36px}nav{margin:8px 0 17px}.hero{padding:20px 17px;position:relative}.hero h1{font-size:34px}.hero div{width:72%}.hero img{position:absolute;width:30%;right:1%;bottom:21%}.hero p{font-size:13px}.hero .eyebrow{font-size:10px}h2{font-size:34px}h3{font-size:26px}dialog{margin:auto auto 0;padding:20px;border-radius:20px 20px 0 0}.actions{bottom:-20px;padding-bottom:calc(15px + env(safe-area-inset-bottom))}.record button{padding:10px 15px}.row{gap:9px}.session{grid-template-columns:1.6fr 1fr 1fr auto}.session label{font-size:12px}.actions{gap:8px}}
@media(prefers-reduced-motion:no-preference){dialog[open],section:not([hidden]){animation:appear .54s cubic-bezier(.19,.78,.2,1)}@keyframes appear{from{opacity:0;translate:0 12px}}}
#matches form{display:grid;gap:8px}#matches input{min-width:0;width:100%;font-size:16px}.guestActions{display:flex;flex-wrap:wrap;gap:10px}.guestActions input{flex:1 1 160px}.guestActions button{flex:1 0 auto}#guestStatus:empty{display:none}
.waiverRows{margin:0 0 20px;background:#fff3ef;padding:12px 16px;border-radius:14px}.waiverRows summary{cursor:pointer;font-size:14px}.waiverRows .row{padding:12px 0 0;gap:10px}.waiverRows small{display:block;overflow-wrap:anywhere}.waiverRows .quiet{flex:none;padding:9px 13px;font-size:13px}
.buyerContact .row{flex-wrap:wrap}.buyerContact strong{overflow-wrap:anywhere}.buyerContact a{color:inherit;display:inline-flex;align-items:center;min-height:44px;text-underline-offset:3px}
</style><link rel="stylesheet" href="/ideas.css"><link rel="stylesheet" href="/studio-notes.css"><link rel="stylesheet" href="/studio.css?v=inventory2"></head><body>
<header><button id="more" aria-label="Studio options" aria-haspopup="dialog"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button><button id="brandHome" aria-label="Dashboard overview"><img src="/ps.svg" alt="The Pilates Social"></button><button id="sync" aria-label="Refresh dashboard" title="Refresh dashboard"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"><path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/></svg></button><nav aria-label="Dashboard"><button id="homeTab" aria-pressed="false"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.55"><path d="M3 10L12 3L21 10V21H15V14H9V21H3Z"/></svg><span>Overview</span></button><button id="eventTab" aria-pressed="false"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.55"><path d="M3 6H21V21H3ZM7 3V8M17 3V8M3 11H21"/></svg><span>Events</span></button><button id="orderTab" aria-pressed="false"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.55"><path d="M2 6H22V10A2 2 0 0 0 22 14V18H2V14A2 2 0 0 0 2 10ZM15 7V9M15 11V13M15 15V17"/></svg><span>Orders</span></button><button id="vendorTab" aria-pressed="false"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.55"><path d="M3 11V21H21V11M2 10L5 3H19L22 10Q19 14 15 10Q12 14 9 10Q5 14 2 10M9 21V15H15V21"/></svg><span>Vendors</span></button><button id="ideaTab" aria-pressed="false"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.55"><path d="M3 6H21V19H3ZM3 6L12 13L21 6"/></svg><span>Idea Box</span></button></nav></header>
<dialog id="options" aria-labelledby="optionsTitle"><div class="row"><h2 id="optionsTitle">Studio</h2><button class="x" aria-label="Close">×</button></div>
<div class="menuList"><a href="/">View website ↗</a><a href="/tickets/email-preview" target="_blank" rel="noopener">Preview emails ↗</a><a href="/checkin/preview" target="_blank" rel="noopener">Test scanner ↗</a>
<button id="lockStudio">Lock Studio</button><button id="forgetStudio">Sign out</button></div></dialog>
<main><h1 class="reader" id="hello">Studio</h1>
<p id="mode" hidden></p><div id="status" role="status">Opening studio…</div>
<div id="content" hidden>
<section id="home">
<div class="eventCard">
<div class="feature">
<div class="art"><img src="/toast.webp" alt=""></div>
<div class="summary"><h2 id="title"></h2><p id="meta"></p></div>
<button id="manage" aria-label="Edit event">Edit</button>
</div>
<div class="metrics" id="metrics"></div>
<a class="primary gate" id="door" href="/checkin#studio">Check in guests <span aria-hidden="true">↗</span></a>
<details id="journey" style="margin-top:20px"><summary style="cursor:pointer">Ticket activity</summary>
<div class="metrics" id="steps"></div><p class="note" id="idle"></p>
<small>Latest 5,000 ticket page visits. Repeat visits count separately. Unfinished means checkout started without a confirmed purchase after 30 minutes.</small></details>
</div>
<div class="panels">
<article><h3>Classes</h3><div id="classes"></div></article>
<article id="inbox" hidden><h3>Needs attention</h3><button id="applications">Vendors <span><b id="count"></b> pending ›</span></button><button id="notesLink">Idea Box <span><b id="waiting"></b> waiting ›</span></button><button id="reviewLink">Orders <span id="reviewCount"></span></button></article>
</div>

</section>
<section id="notes" hidden>
 <div class="drawingRoom">
  <div class="boxArt" aria-hidden="true"><img src="/idea-box.webp" width="1254" height="1254" alt="">
    <span class="boxSlit"><span class="notelet"><span>Dear Pilates Social,</span></span></span>
  </div>
  <div><p class="eyebrow">Community notes</p><h2 id="pool">The idea box</h2><p class="note" id="drawHint">Each note gets one turn.</p>
  <button class="primary" id="draw" disabled>Draw a note</button></div>
 </div>
 <div class="row toolbar"><h3>Drawn notes</h3><select id="noteFilter" aria-label="Show notes">
  <option value="">All active</option><option value="drawn">Drawn</option><option value="saved">Saved</option><option value="used">Used</option><option value="featured">Featured</option><option value="archived">Archived</option>
 </select></div>
 <div id="drawHistory"></div>
</section>
<section id="vendors" hidden><div class="row"><h2>Applications</h2><a href="/vendors">Vendor page ↗</a></div>
<div class="row toolbar"><input id="search" placeholder="Search vendors" type="search" aria-label="Search vendors"><select id="filter" aria-label="Application status"><option value="pending">Pending</option><option value="approved">Approved</option><option value="declined">Declined</option><option value="">All vendors</option></select></div>
<div id="list"></div></section>
<section id="events" hidden><div class="row"><h2>Events</h2><button class="primary" id="create">New event</button></div>

<div id="schedule"></div><details id="setup"><summary>Checkout setup <span id="setupState"></span></summary><p class="note" id="installMode"></p><div id="checks"></div><p class="note" id="customerAccess" role="status" hidden></p><button id="testSquare" class="quiet">Test Square connection</button><p role="status" id="result"></p><div class="menuList"><a href="/tickets" target="_blank" rel="noopener">View checkout ↗</a><a href="/tickets?view=release" target="_blank" rel="noopener">Release page ↗</a></div></details>
</section><section id="sales" hidden><div class="row"><h2 id="orderTitle">Orders</h2><a class="gate primary" href="/checkin#studio">Check in guests</a></div>
<div class="row toolbar"><input type="search" id="query" placeholder="Name or ticket" aria-label="Find by buyer, guest, receipt, ticket or order"><select id="kind" aria-label="Order status"><option value="bookings">Bookings</option><option value="">All orders</option><option value="paid">Paid</option><option value="arrived">Checked in</option><option value="waiting">Expected</option><option value="review">Review</option><option value="held">Held</option><option value="refunded">Refunded</option><option value="processing">Processing</option><option value="released">Released</option><option value="expired">Expired</option></select></div><div id="orders" aria-live="polite"></div>
<details id="legacy" hidden><summary>Import earlier Square sales</summary>
<button id="findGuests" class="quiet" disabled>Find purchases</button><p id="guestStatus" class="note" role="status"></p><div id="matches"></div></details></section>
</div></main>
<dialog id="unfold" aria-labelledby="fromName">
<button class="x" aria-label="Close">×</button><img src="/ps.svg" height="36" alt="">
<p class="eyebrow" id="noteTopic"></p>
<p id="prose"></p><h3 id="fromName"></h3>
<p class="note" id="consentNote"></p>
<div id="noteActions"></div>
<p role="alert" class="error" id="noteProblem"></p>
</dialog>
<dialog id="review" aria-label="Review vendor"><div class="row"><h2 id="brand"></h2><button class="x" aria-label="Close">×</button></div><div id="vendorInfo"></div><div id="booking"></div><p class="note">Your decision stays private. Contact the vendor separately to confirm a spot or website feature.</p><div class="actions" id="decisions"></div></dialog>
<dialog id="editor" aria-label="Event settings"><div class="row"><h2 id="editTitle">Edit event</h2><button class="x" aria-label="Close">×</button></div>
<form id="fields"><div class="grid"><label class="full">Event name<input name="title" maxlength="54" required></label>
<label>Date in Houston<input type="date" name="date" min="2000-01-01" max="2099-12-31"></label><label>If date is pending<input name="when" placeholder="Coming soon" maxlength="32"></label>
<label class="full">Public venue name · no street address<input name="venue" maxlength="120" placeholder="Houston · Venue to come"></label>
<label>Ticket price ($)<input name="price" type="number" min="0" max="10000" step=".01" inputmode="decimal" required></label>
<label>Fee per ticket ($)<input name="fee" type="number" min="0" max="1000" step=".01" inputmode="decimal" required></label>
<label>Max per order<input name="limit" type="number" min="1" max="4" inputmode="numeric" required></label>
<label>Visibility<select name="state"><option value="draft">Draft</option><option value="featured">Featured</option><option value="archived">Archived</option></select></label></div>
<p class="note" id="total"></p><h3>Sales window</h3>
<p class="note">Houston time. Leave both blank for an undated preview. Sales must close by the first class. Turn off sales approval below to pause new orders.</p>
<div class="grid"><label class="full">Opens<input type="datetime-local" name="opens"></label><label class="full">Closes<input type="datetime-local" name="closes"></label></div><h3>Classes</h3><p class="note">Houston time. Leave seats blank if undecided. Enter 0 to close a class.</p><div id="times"></div><button type="button" id="addSlot">+ Add a class</button>
<h3>Release details</h3>
<label>Private address · confirmation emails only<input name="address" maxlength="260" autocomplete="off"></label>
<label>Waiver, sales and refund terms<textarea name="waiver" rows="6" maxlength="3000" style="display:block;width:100%;font:16px/1.4 Text;resize:vertical;color:inherit;border:1px solid #e4ced3;padding:12px;border-radius:10px"></textarea></label>
<label>Terms version<input name="waiverVersion" maxlength="48" placeholder="e.g. 1.0"></label>
<label style="display:flex;align-items:center;gap:12px"><input name="accepted" type="checkbox" style="width:20px">I approve these terms and want to open sales during the chosen window.</label>
<p class="note" id="replace"></p><div class="actions"><div id="warning" class="error" role="alert"></div><button type="button" class="quiet" id="cancel">Cancel</button><button class="primary">Save changes</button></div></form></dialog>
<script src="/studio.js?v=inventory2"></script></body></html>

`

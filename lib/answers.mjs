// Shared public copy. Never pass the private calendar to a renderer.
export const intro='The Pilates Social HTX hosts mat Pilates pop-ups in Houston, Texas. Come on your own or bring a friend for a guided class, then stay to meet other guests and shop Houston brands.'
export const homeQuestions=[
 ['Can I come solo?', 'Yes. Come meet the girls after class.'],
 ['Do I need my own mat?', 'Bring your own mat if you have one. If not, we have a few you can borrow.'],
 ['What happens after class?', 'Stay to meet other guests, take photos and browse the Houston vendor tables.']
]
export const visit=[
 ['Can I come alone?', 'Yes. Say hello to the hosts when you arrive. After class, the vendor tables are an easy place to start a conversation or find someone to take a photo with.'],
 ['What should I bring?', 'Bring your own mat if you have one. If not, we have a few you can borrow. Have your ticket QR code ready on your phone for check-in. This is a mat class, so you won’t need a reformer.'],
 ['Where is the pop-up?', 'We meet at venues around Houston. Check the next event listing for the venue name. The street address is sent privately in your confirmation email after purchase.'],
 ['How do I book with friends?', 'When online sales open, pick the same class time and choose one ticket per person. Check the total before continuing to Square. Spots are limited.'],
 ['How much is a ticket?', 'Prices vary by event. When online sales open, the ticket page shows the price and any fees before you pay. A past event’s price does not guarantee the next one.']
]
export const partners=[
 ['Who can apply?', 'Houston makers, shops and wellness brands can apply for a pop-up table, a website feature or both. At our first Social, boldBLOOM brought grip socks and towels for guests to browse after class.'],
 ['What should I include?', 'Share your brand name, contact email and an Instagram profile or website. Tell us what guests could see, try or take home. A few specific items help us picture your table.'],
 ['Does applying reserve a table?', 'No. The application is free. The hosts review each brand before offering a spot. If you receive a private invitation, check the event, fee and terms before booking. A website feature is a separate request.'],
 ['Can I apply without attending in person?', 'Yes. Choose the website feature option if you want us to consider your brand online only. Choose “Pop-up and website” if you’d also like to set up a table at a future event.'],
 ['What should I bring as a vendor?', 'Bring your own table and setup. Check your host’s instructions for load-in and venue guidelines. If your display needs extra space, mention that in your application.']
]
export const recap=[
 ['On the mat','On December 12, 2026, Veronica led two mat Pilates classes at Forme HTX for Mats & Mistletoe, our first Houston pop-up. Each class was scheduled for 45 minutes. Guests brought their own mats and moved together through stretches and focused core work.'],
 ['After class','Between the studio mirror and the vendor tables, there was time to take photos and meet the people on the next mat. The holiday details included embroidered totes, treats and a hand-painted welcome sign.'],
 ['Houston brands at the Social','One of our favorite details was the way boldBLOOM paired patterned towels with rows of colorful grip socks. You can see the display below. Tap the album link to watch the class film and swipe through the photos.'],
 ['What made this a pop-up?', 'We spent one Saturday morning together at Forme HTX. The next Social may have a different instructor or venue. A ticket covers the session you choose, so check the event details each time you book.'],
 ['Coming to the next one?', 'Mats & Mistletoe has ended. Each pop-up has its own theme, venue and booking window. Check the Houston events guide before making plans with a friend. If there’s a local brand you’d like to see at the next Social, leave its name in the Idea Box.']
]
export const about=[
 ['Who hosts The Pilates Social HTX?', 'Sisters Aileen and Annalie host The Pilates Social HTX in Houston, Texas. We started it because we wanted a way to meet other women that felt as easy as rolling out a mat next to someone.'],
 ['How our mornings work','We bring a Pilates instructor, a Houston venue and local brands together for a pop-up. The instructor leads the mat class. We host the social time afterward so you have a reason to stick around and introduce yourself.'],
 ['Where it started','Our first event was Mats & Mistletoe at Forme HTX on December 12, 2026. Veronica taught the class. The photos in our event album show the mats, the holiday setup and the vendor tables.'],
 ['Thinking of coming solo?', 'Lots of conversations start with a small question. Ask us where to put your mat, what’s on the vendor tables or who’s teaching that day. You don’t need a group to book a spot.'],
 ['Help pick the next theme','Want a particular playlist, snack or local vendor? Write your idea and first name in the Idea Box. We draw suggestions as we plan future events. You choose whether we can feature your note publicly.']
]
export const contact=[
 ['How do I reach the hosts?', 'Send a direct message to @thepilatessocialhtx on Instagram. Aileen and Annalie host our Houston mat Pilates pop-ups. Tell us which Social you’re asking about so we can point you in the right direction.'],
 ['Can’t find your ticket?', 'Search your inbox and spam folder for The Pilates Social HTX. If you still need help, message us privately with the event name and class time. Keep your QR code, payment details and confirmation link private.'],
 ['Coming for the first time?', 'Check the event guide for what to bring, how to book with friends and where to find the venue details. If you need to know about step-free entry or parking, ask us about the specific venue before booking.'],
 ['Want to teach or bring your brand?', 'Instructors can introduce themselves on Instagram with a little about the classes they teach. For a vendor table, check the vendor guide for application details. A direct message doesn’t reserve a spot.'],
 ['Have an idea for a Social?', 'Use the Idea Box to suggest a theme, a playlist or a local business you’d love to see. Leave out personal details and ticket questions. The hosts draw these notes when planning future events.']
]
export function markdown(path,event,closed){
 const parts={'/':homeQuestions, '/contact':contact, '/events':visit,'/about':about,'/vendors':partners,'/events/mats-and-mistletoe':recap}[path]
 const text=parts.map(([q,a])=>'## '+q+'\n\n'+a)
 if(path==='/vendors')text.unshift(closed?'Vendor applications and reservations are currently closed.':'Applications are free. Applying does not reserve a spot.')
 if(event&&event.window!=='ended'){
  const title=[event.title,event.date||event.when,event.venue].filter(Boolean).join(' · ').replace(/[\r\n<>\\[\]*_`#]/g,' ')
  text.unshift('Next Houston Social: '+title+'. '+(event.candlelight&&event.mode==='closed'?'7 PM Houston time. Drake × Rihanna all night. Bring your own mat if you have one. If not, we have a few you can borrow. [View tickets](https://pilatessocialhtx.com/tickets).':event.mode==='live'?'Tickets are $'+((event.price+event.fee)/100).toFixed(2)+' per person including fees. [Check availability](https://pilatessocialhtx.com/tickets).':'Ticket sales are closed.'))
 }
 return [intro,...text].join('\n\n')
}

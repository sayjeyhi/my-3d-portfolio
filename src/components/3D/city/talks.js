import { REPLIES, TALK_REPLIES, VISITOR } from './replies.js'
import { visitFiles } from '../visit/talk.js'
import { theftFiles } from '../ride/theft.js'

/**
 * Everybody who stands on the street, with one ElevenLabs voice for all their lines. The lines are for the
 * visitor, in this order: the first meeting, the visitor comes back, rain, fright, and then other things.
 *
 * A line is '[mood] Dutch words | English words', and people who speak Persian have it as a third part. They use it
 * for a visitor who answers in Persian. The person says a line in one of the languages, see
 * `language.js`. Nobody sees the words between [ ], they are for the voice. The files in `public/audio/talks`
 * have the language, the name of the person and the place of the line, like `nl/lotte-0.mp3`. After a change,
 * delete the old files and run `node scripts/make-voices.mjs`.
 */
export const PEOPLE = {
  sanne: {
    sex: 'f',
    voice: 'SXBL9NbvTrjsJQYay2kT',
    lines: [
      '[cheerfully] Hé hallo! Wat een leuke fiets heb jij. | Hey, hello! What a nice bike you have.',
      '[amused] Daar ben je weer! Kon je ons niet missen? | There you are again! Did you miss us?',
      '[sighs] Natuurlijk regent het. Ik heb net mijn haar gedaan. | Of course it rains. I just did my hair.',
      '[screams] Aaah! Kijk uit! | Aaah! Look out!',
      '[curious] Woon jij hier in de buurt? | Do you live around here?',
      '[whispers] Weet je wat ze hier voor een kamer vragen? | Do you know what they ask for a room here?',
      '[laughs] Ik zoek al drie jaar een huis. Drie jaar! | I have looked for a house for three years. Three!',
      '[warmly] Fijne dag nog, hè! | Have a nice day!',
      '[impressed] Jafar heeft hier een heel huis. In een browser! | Jafar has a whole house here. In a browser!'
    ]
  },
  daan: {
    sex: 'm',
    voice: 'fzC7H9Y1bPn3gzVLtghe',
    lines: [
      '[friendly] Hoi! Alles goed? | Hi! All good?',
      '[surprised] Hé, jij weer! Rondje gemaakt? | Hey, you again! Did you ride a round?',
      '[relaxed] Het is maar water, hoor. | It is only water, you know.',
      '[shouts] Ho ho ho! Remmen! | Whoa! Brake!',
      '[curious] Heeft die fiets eigenlijk versnellingen? | Does that bike have gears?',
      '[amused] Ik heb thuis vier fietsen. Er rijdt er één. | I have four bikes at home. One of them works.',
      '[thoughtful] Altijd twee sloten gebruiken. Altijd. | Always use two locks. Always.',
      '[cheerfully] Nou, trap ze, hè! | Well, enjoy the ride!',
      '[amused] Zelfs mijn kapotte fiets heeft minder bugs dan mijn werk. | Even my broken bike has fewer bugs than my work.'
    ]
  },
  ilse: {
    sex: 'f',
    voice: '46eAUFOjYHnAbq9XpWMc',
    lines: [
      '[warmly] Goedemiddag. Lekker aan het fietsen? | Good afternoon. Enjoying your ride?',
      '[cheerfully] Ha, daar hebben we onze fietser weer! | Ha, there is our cyclist again!',
      '[amused] Kom maar onder de boom staan, dan blijf je droog. | Come under the tree, then you stay dry.',
      '[gasps] Jeetje! Rustig aan! | Gosh! Slow down!',
      '[curious] Ben je verdwaald? Volg gewoon de bordjes. | Are you lost? Just follow the signs.',
      '[whispers] Die twee praten de hele dag over huizen. | Those two talk about houses all day.',
      '[warmly] Neem een stroopwafel, als je langs de markt komt. | Get a stroopwafel if you pass the market.',
      '[thoughtful] De bladeren vallen vroeg dit jaar. | The leaves fall early this year.'
    ]
  },
  femke: {
    sex: 'f',
    voice: 'OlBRrVAItyi00MuGMbna',
    lines: [
      '[friendly] Hoi! Pas goed op die fiets van je. | Hi! Take good care of that bike.',
      '[relieved] Gelukkig, je hebt je fiets nog. | Good, you still have your bike.',
      '[annoyed] Nu wordt mijn zadel ook nog nat. | Now my saddle gets wet too.',
      '[shouts] Hé! Kijk uit waar je rijdt! | Hey! Watch where you ride!',
      '[sarcastic] Dit is al zijn vijfde fiets dit jaar. | This is his fifth bike this year.',
      '[curious] Heb jij toevallig een zwarte fiets gezien? | Did you happen to see a black bike?',
      '[amused] Ze zijn hier allemaal zwart, ik weet het. | They are all black here, I know.',
      '[serious] Zet hem vast aan de brug. Dat is het veiligst. | Lock it to the bridge. That is the safest.',
      '[thoughtful] Jafar bouwde een hele stad. Dan kan een fiets er ook nog wel bij. | Jafar built a whole city. He can add one more bike.'
    ]
  },
  bas: {
    sex: 'm',
    voice: 'AVIlLDn2TVmdaDycgbo3',
    lines: [
      '[suspicious] Wacht even. Is dat mijn fiets? | Wait. Is that my bike?',
      '[suspicious] Laat nog eens kijken. Nee, toch niet mijn fiets. | Let me look again. No, not my bike.',
      '[sighs] Fiets weg, en nu ook nog regen. | My bike is gone, and now it rains too.',
      '[panicked] Whoa! Bijna! | Whoa! That was close!',
      '[sad] Hij stond hier. Precies hier. | It was here. Right here.',
      '[thoughtful] Misschien ligt hij in de gracht. | Maybe it is in the canal.',
      '[hopeful] Een groene bel, een scheef stuur. Niet gezien? | A green bell, a crooked handlebar. Not seen?',
      '[sighs] Ik ga wel lopen. | I will just walk.',
      '[proudly] Ik heb mijn fiets als vermist opgegeven. Op LinkedIn. | I reported my bike as missing. On LinkedIn.'
    ]
  },
  noor: {
    sex: 'f',
    voice: '94W4cf0CMSgymY1uoRiX',
    lines: [
      '[cheerfully] Hoi! Jij komt vast niet van hier. | Hi! You are not from here, I guess.',
      '[laughs] Hé, je bent er weer! Al een kroket gehad? | Hey, you are back! Did you have a kroket yet?',
      '[amused] Welkom in Nederland! Dit is dus zomer. | Welcome to the Netherlands! So this is summer.',
      '[screams] Aaah! Niet over mijn tenen! | Aaah! Not over my toes!',
      '[whispers] Ik eet hagelslag als avondeten. Niet verder vertellen. | I eat sprinkles for dinner. Tell nobody.',
      '[curious] Drink jij melk bij de lunch? | Do you drink milk with your lunch?',
      '[enthusiastic] Proef de haring! Met uitjes! | Try the herring! With onions!',
      '[friendly] Eet smakelijk, voor straks. | Enjoy your meal, for later.'
    ]
  },
  ruben: {
    sex: 'm',
    voice: 'YgjXqgzBJa9op0K278OW',
    lines: [
      '[friendly] Hallo daar! Heb je al geluncht? | Hello there! Did you have lunch yet?',
      '[amused] Terug voor het eten, zeker? | Back for the food, I guess?',
      '[sighs] Weg is mijn terrasje. | There goes my seat outside.',
      '[shouts] Hé! Ik sta hier te eten! | Hey! I am eating here!',
      '[serious] Een broodje eet je gewoon met je handen. | You just eat a sandwich with your hands.',
      '[excited] Om de hoek hebben ze de beste appeltaart. | Around the corner they have the best apple pie.',
      '[amused] Met slagroom. Altijd met slagroom. | With whipped cream. Always with whipped cream.',
      '[curious] Wat eten jullie thuis eigenlijk? | What do you eat at home, actually?',
      '[serious] Ik geef deze stad vijf sterren. De friet krijgt er zes. | I give this city five stars. The fries get six.'
    ]
  },
  lars: {
    sex: 'm',
    voice: 'jfwdd64Nlhnj6vcFqRHZ',
    lines: [
      '[cheerfully] Yo! Lekker bezig! | Yo! Good job!',
      '[laughs] Daar is de kampioen weer! | There is the champion again!',
      '[amused] Regenbanden erop? | Did you put your rain tyres on?',
      '[panicked] Wow, wow, wow! | Whoa, whoa, whoa!',
      '[teasing] Kun jij al met losse handen fietsen? | Can you ride with no hands yet?',
      '[excited] Doe eens op één wiel! | Do it on one wheel!',
      '[whispers] Zij hebben het alweer over eten. | They are talking about food again.',
      '[relaxed] Ik wacht gewoon op de tram, hoor. | I am just waiting for the tram.'
    ]
  },
  eva: {
    sex: 'f',
    voice: 'BANkZqaBbDfG4I2beHSk',
    lines: [
      '[cheerfully] Hallo! Mooi weertje, hè? | Hello! Nice weather, right?',
      '[cheerfully] Hoi weer! Nog steeds mooi weer, toch? | Hi again! Still nice weather, right?',
      '[surprised] Regen? Daar zei mijn app niks over! | Rain? My app said nothing about that!',
      '[gasps] Oei! Dat scheelde niks! | Oh! That was close!',
      '[confident] Morgen wordt het twintig graden. Echt waar. | Tomorrow it will be twenty degrees. Really.',
      '[curious] Heb je wel een jas bij je? | Did you bring a coat?',
      '[amused] Hij gelooft me nooit. | He never believes me.',
      '[warmly] Geniet van het zonnetje! | Enjoy the sun!'
    ]
  },
  joost: {
    sex: 'm',
    voice: 'cblS8WYNsiBLGnlV6jjx',
    lines: [
      '[deadpan] Hallo. Het gaat zo regenen. | Hello. It will rain soon.',
      '[deadpan] Je bent terug. De regen straks ook. | You are back. The rain will be too.',
      '[proudly] Zie je wel? Ik zei het toch! | You see? I told you!',
      '[shouts] Hé! Doe normaal! | Hey! Act normal!',
      '[serious] Zie je die wolk daar? Die komt hierheen. | See that cloud? It comes our way.',
      '[sarcastic] Wind mee is hier zeldzaam. | A tailwind is rare here.',
      '[amused] Ik vertrouw alleen mijn knie. Die voelt regen. | I only trust my knee. It feels rain.',
      "[sighs] Ik heb voor de zekerheid twee paraplu's. | I have two umbrellas, just to be safe.",
      '[deadpan] Jafar kan alles automatiseren. Behalve de zon. | Jafar can automate everything. Except the sun.'
    ]
  },
  lotte: {
    sex: 'f',
    voice: '7qdUFMklKPaaAVMsBTBt',
    lines: [
      '[cheerfully] Hoi! Kom je voor Jafar? Het kantoor is hier. | Hi! Are you here for Jafar? The office is here.',
      '[cheerfully] Hé, welkom terug! Heb je alles gezien? | Hey, welcome back! Did you see everything?',
      '[laughs] Snel naar binnen, je wordt kletsnat! | Quick, go inside, you are getting soaked!',
      '[gasps] Hé! Voorzichtig, joh! | Hey! Be careful!',
      '[delighted] Wat een mooie tulpen in je krat! | What beautiful tulips in your crate!',
      '[curious] Heb je de projecten al bekeken? Gewoon rechtdoor. | Did you see the projects yet? Just go straight.',
      '[whispers] Hij zit binnen te programmeren. Al uren. | He is coding inside. For hours already.',
      '[warmly] Er staan twaalf tulpen in de stad. Zoek ze allemaal! | There are twelve tulips in the city. Find them all!',
      '[friendly] Kan ik je ergens mee helpen? | Can I help you with something?',
      '[proudly] Hij is ook architect. Van software. Vraag hem niet om een dakkapel. | He is an architect too. Of software. Do not ask him for a roof.',
      '[whispers] Zeg dat Lotte je stuurde. Dan krijg ik koffie. | Tell him that Lotte sent you. Then I get a coffee.'
    ]
  },
  thijs: {
    sex: 'm',
    voice: 'dLPO5AsXc3FZDbTh1IKa',
    lines: [
      '[friendly] Goedemiddag! Mooie fiets, zeg. | Good afternoon! Nice bike.',
      '[amused] Hé, daar ben je weer. Beetje kunnen fietsen? | Hey, there you are again. Did you have a good ride?',
      '[laughs] Echt Amsterdams weer dit. | This is real Amsterdam weather.',
      '[shouts] Ho! Rustig aan, joh! | Whoa! Take it easy!',
      '[serious] Zet hem wel goed op slot, hè. | Do lock it well.',
      '[concerned] Pas op voor de tramrails. Daar blijf je zo in hangen. | Mind the tram rails. A wheel gets stuck fast.',
      '[amused] Ik ben mijn sleutel kwijt. Alweer. | I lost my key. Again.',
      '[curious] Wat vind je van de stad? | What do you think of the city?',
      '[thoughtful] Kijk ook even op de brug, daar staat er vast één. | Look on the bridge too, there must be a tulip.',
      '[amused] Jafar kwam uit Iran naar Nederland. Vast voor het weer. | Jafar came from Iran to the Netherlands. For the weather, I guess.'
    ]
  },
  anouk: {
    sex: 'f',
    voice: '8B6lPskx1bcErhNkFdqo',
    lines: [
      '[friendly] Hallo! Heb jij een paraplu bij je? | Hello! Do you have an umbrella?',
      '[amused] Je bent droog gebleven. Knap! | You stayed dry. Well done!',
      '[triumphant] Ha! Wat zei ik? Regen! | Ha! What did I say? Rain!',
      '[screams] Aaah! Pas op! | Aaah! Watch out!',
      '[deadpan] Het is hier altijd bijna aan het regenen. | It is always almost raining here.',
      '[laughs] Hij draagt nooit een jas. Nooit. | He never wears a coat. Never.',
      '[curious] Wat voor weer is het bij jou thuis? | How is the weather where you live?',
      '[warmly] Kijk ook even om je heen. Zo mooi hier! | Do look around you. So beautiful here!',
      '[whispers] De duiven hier werken voor de gemeente. | The pigeons here work for the city.'
    ]
  },
  sem: {
    sex: 'm',
    voice: '4lUd3J8K9ufxisvqDzR0',
    lines: [
      '[confident] Hé! Lekker weer, toch? | Hey! Nice weather, right?',
      '[cheerfully] Ha, ben je daar weer! | Ha, there you are again!',
      '[stubborn] Dit is geen regen. Dit is mist. | This is not rain. This is mist.',
      '[shouts] Hé, gek! Kijk uit! | Hey, crazy! Look out!',
      '[proudly] Ik loop hier altijd in mijn T-shirt. | I always walk here in my T-shirt.',
      '[excited] In de zomer spring ik zo de gracht in. | In summer I jump right into the canal.',
      '[whispers] Eigenlijk heb ik het best koud. | Actually, I am quite cold.',
      '[friendly] Fijne rit nog, hè! | Have a good ride!'
    ]
  },
  mees: {
    sex: 'm',
    voice: '2PMXFe39H0c2xzwtr1Re',
    lines: [
      '[shy] Oh, eh, hoi. | Oh, uh, hi.',
      '[happy] Hé, je bent teruggekomen! | Hey, you came back!',
      '[amused] Nu hebben ze eindelijk een antwoord. | Now they finally have an answer.',
      '[panicked] Help! | Help!',
      '[sighs] Ze hebben het al een uur over het weer. | They have talked about the weather for an hour.',
      '[curious] Mag ik een keer op jouw fiets? | Can I ride your bike some time?',
      '[whispers] Neem me mee. Alsjeblieft. | Take me with you. Please.',
      '[thoughtful] Er zwom net een meerkoet voorbij. | A coot just swam past.'
    ]
  },
  iris: {
    sex: 'f',
    voice: '5sOQIpQbG4XwqbEbuGNB',
    lines: [
      '[friendly] Hoi! Werk jij ook in de IT? | Hi! Do you work in IT too?',
      '[amused] Je bent terug! Is er iets stuk? | You are back! Is something broken?',
      '[sighs] Fijn. Mijn laptop zit in deze tas. | Great. My laptop is in this bag.',
      '[gasps] Jemig! Kijk uit! | Jeez! Look out!',
      '[serious] Nooit iets live zetten op vrijdag. | Never put anything live on a Friday.',
      '[whispers] De server ligt eruit. Maar niemand weet het nog. | The server is down. But nobody knows yet.',
      '[laughs] Het werkte wel op zijn laptop. | It did work on his laptop.',
      '[tired] Ik heb zo weer een vergadering. | I have another meeting soon.',
      '[amused] Jafar geeft praatjes over React. Ik knik altijd op tijd. | Jafar gives talks about React. I always nod on time.'
    ]
  },
  niels: {
    sex: 'm',
    voice: 'tvFp0BgJPrEXGoDhDIA4',
    lines: [
      '[friendly] Hallo! Zoek je iemand? | Hello! Are you looking for somebody?',
      '[amused] Hé! Tweede versie van dezelfde fietser. | Hey! Version two of the same cyclist.',
      '[deadpan] Dit stond niet in de planning. | This was not in the planning.',
      '[shouts] Stop! Stop! Stop! | Stop! Stop! Stop!',
      '[curious] Heb jij je code al getest? | Did you test your code yet?',
      '[confident] Heb je het al uit en aan gezet? | Did you turn it off and on again?',
      '[sighs] Vijf minuten overleg, zeiden ze. | A five-minute meeting, they said.',
      '[cheerfully] Eerst koffie. Dan pas werken. | Coffee first. Then work.',
      '[dramatic] Ik las zijn code. Ik moest huilen. Van geluk! | I read his code. I had to cry. Of joy!'
    ]
  },
  fleur: {
    sex: 'f',
    voice: 'PWSsuWP2rj5xoCLT1qsQ',
    lines: [
      '[excited] Hoi! Wat leuk, bezoek! | Hi! How nice, a visitor!',
      '[delighted] Je bent er weer! Gezellig! | You are back! How nice!',
      '[laughs] Rennen! Of nee, fietsen! | Run! Or no, ride!',
      '[screams] Iiieh! | Eeek!',
      '[whispers] Ik snap niks van hun werk. | I do not understand their work at all.',
      '[curious] Ben je hier voor het eerst? | Is this your first time here?',
      '[enthusiastic] Je moet echt op een bootje, hoor! | You really must take a boat!',
      '[cheerfully] Doei! Tot straks! | Bye! See you later!',
      '[stubborn] Jafar zegt dat 3D geen magie is. Ik geloof hem niet. | Jafar says that 3D is not magic. I do not believe him.'
    ]
  },
  roos: {
    sex: 'f',
    voice: '6UGZSawYvSTRIMHxH2uW',
    lines: [
      '[cheerfully] Hé! Heb je zin om te zwemmen? | Hey! Do you feel like a swim?',
      '[laughs] Weer terug! En nog steeds droog. | Back again! And still dry.',
      '[amused] Nu wordt iedereen nat, niet alleen wij. | Now everybody gets wet, not only us.',
      '[gasps] Hé! Bijna in het water! | Hey! Almost in the water!',
      '[disgusted] Ze haalden er gisteren een koelkast uit. | Yesterday they pulled a fridge out of it.',
      '[thoughtful] Elk jaar halen ze duizenden fietsen uit de gracht. | Every year they pull thousands of bikes out.',
      '[concerned] Blijf een beetje van de kant, hè? | Stay away from the edge a bit, okay?',
      '[warmly] In de avond is het hier het mooist. | It is most beautiful here in the evening.'
    ]
  },
  koen: {
    sex: 'm',
    voice: 'RRH9oZEaBFwuWBWtFxC4',
    lines: [
      '[enthusiastic] Hallo! Lekker aan het water, hè? | Hello! Nice by the water, right?',
      '[cheerfully] Ha! Toch zin in een duik? | Ha! Do you want a dive after all?',
      '[laughs] Ik was toch al nat. | I was wet already.',
      '[panicked] Hé, hé, hé! Kijk uit! | Hey, hey, hey! Look out!',
      '[proudly] Ik zwem hier elke ochtend. | I swim here every morning.',
      '[confident] Het water is schoon. Bijna schoon. | The water is clean. Almost clean.',
      '[curious] Kun jij van de brug springen? | Can you jump off the bridge?',
      '[friendly] Doe je voorzichtig op de brug? | Will you be careful on the bridge?'
    ]
  },
  gijs: {
    sex: 'm',
    voice: 'pb6qe8wKy786fK6M05tq',
    lines: [
      '[calm] Goeiedag. | Good day.',
      '[amused] Zo. Nog een rondje? | So. Another round?',
      '[relaxed] Goed voor de planten. | Good for the plants.',
      '[shouts] Ho! Hier staan mensen! | Whoa! There are people here!',
      '[thoughtful] Vroeger lag hier een ander schip. | There used to be a different ship here.',
      '[deadpan] Ik houd hun handdoeken vast. | I am holding their towels.',
      '[serious] Van rechts heeft voorrang. Onthoud dat. | Traffic from the right goes first. Remember that.',
      '[relaxed] Haast is nergens goed voor. | There is no need to hurry.'
    ]
  },
  merel: {
    sex: 'f',
    voice: 'mNOlrB5V39qx4wQwSjG3',
    lines: [
      '[friendly] Hallo buur! Of ben je op bezoek? | Hello neighbour! Or are you visiting?',
      '[cheerfully] Ah, jij weer! Je begint erbij te horen. | Ah, you again! You start to belong here.',
      '[annoyed] En ik heb net de ramen gelapt. | And I just cleaned the windows.',
      '[gasps] O jee! Aan de kant! | Oh dear! Move aside!',
      '[amused] Zie je die haak boven het raam? Voor de verhuizing. | See the hook above the window? For moving.',
      '[whispers] Op nummer twaalf speelt iemand trompet. Slecht. | At number twelve somebody plays trumpet. Badly.',
      '[thoughtful] Alle huizen staan hier een beetje scheef. | All houses lean a little here.',
      '[warmly] Doe Jafar de groeten! | Say hi to Jafar!',
      '[deadpan] Mijn kat heeft meer volgers dan ik. | My cat has more followers than I have.'
    ]
  },
  hugo: {
    sex: 'm',
    voice: '49dczJmfGX7RoeudoOPi',
    lines: [
      '[enthusiastic] Hé! Kun jij even helpen tillen? | Hey! Can you help me lift?',
      '[laughs] Precies op tijd! Nog één bank. | Right on time! One more sofa.',
      '[panicked] O nee, de matras staat nog buiten! | Oh no, the mattress is still outside!',
      '[shouts] Kijk uit! Kijk uit! | Look out! Look out!',
      '[proudly] Vierhoog, zonder lift. Elke dag. | Fourth floor, no lift. Every day.',
      '[tired] Mijn rug. Nooit een piano kopen. | My back. Never buy a piano.',
      '[amused] De trap is meer een ladder. | The stairs are more like a ladder.',
      '[cheerfully] Succes ermee, hè! | Good luck!'
    ]
  },
  linde: {
    sex: 'f',
    voice: 'KhYneopLIEaUSIqd0XIG',
    lines: [
      '[friendly] Hoi! Weet jij hier een goedkoop café? | Hi! Do you know a cheap café here?',
      '[amused] En, heb je er één gevonden? | So, did you find one?',
      '[sighs] Nou, dan toch maar naar binnen. | Well, let us go inside then.',
      '[shouts] Hé! Mijn koffie! | Hey! My coffee!',
      '[shocked] Bijna vijf euro voor een koffie! | Almost five euros for a coffee!',
      '[amused] Ik neem voortaan mijn eigen thermoskan mee. | From now on I bring my own flask.',
      '[serious] Koffie met één koekje. Dat is de regel. | Coffee with one cookie. That is the rule.',
      '[warmly] Neem lekker een pauze, joh. | Take a nice break.'
    ]
  },
  pieter: {
    sex: 'm',
    voice: '62klqbsYqbynbr66ypRt',
    lines: [
      '[calm] Goedemiddag. Rustig aan, het is geen race. | Good afternoon. Take it easy, it is not a race.',
      '[amused] Ah, een vaste klant. | Ah, a regular.',
      '[relaxed] Even schuilen. Het waait zo over. | Take shelter. It will pass soon.',
      '[shouts] Hé! Kalm aan! | Hey! Calm down!',
      '[sarcastic] Je betaalt hier voor het uitzicht. | You pay for the view here.',
      '[thoughtful] Mijn vader betaalde nog een gulden. | My father still paid one guilder.',
      '[friendly] Dit is het mooiste stukje van de gracht. | This is the prettiest part of the canal.',
      '[relaxed] Fiets maar lekker door. Ik blijf nog even staan. | Just ride on. I will stay here a while.',
      '[amused] Een programmeur bestelt één koffie en blijft vier uur. | A programmer orders one coffee and stays for four hours.'
    ]
  },
  kees: {
    sex: 'm',
    voice: 'T6sdx9oLQ9xfxeKIi6AM',
    lines: [
      '[friendly] Dag! Kom je naar de boten kijken? | Hello! Are you here to look at the boats?',
      '[amused] Zo, ben je weer aan wal? | So, back on shore?',
      '[relaxed] Water van boven, water van onder. | Water from above, water from below.',
      '[shouts] Man overboord! Bijna dan! | Man overboard! Almost!',
      "[nostalgic] Ik ben op zo'n boot geboren. | I was born on a boat like that.",
      '[proudly] Die boot is ouder dan mijn opa. | That boat is older than my grandfather.',
      '[whispers] Hij lekt een beetje. Zeg maar niks. | It leaks a little. Say nothing.',
      '[friendly] Goeie vaart, schipper! | Safe travels, skipper!',
      '[proudly] Mijn boot draait ook in de cloud. Als het mistig is. | My boat runs in the cloud too. When it is foggy.'
    ]
  },
  jan: {
    sex: 'm',
    voice: 'vjeU1L5RIGPyrwuboFwz',
    lines: [
      '[calm] Hallo. Mooi plekje, hè? | Hello. Nice spot, right?',
      '[friendly] Kijk aan, onze fietser. | Look at that, our cyclist.',
      '[deadpan] Nu staat die boot nog schever. | Now that boat leans even more.',
      '[panicked] Oei, oei, oei! | Oh, oh, oh!',
      '[thoughtful] Welke kant is eigenlijk noord? | Which way is north, actually?',
      '[whispers] Hij vertelt dat verhaal elke dag. | He tells that story every day.',
      '[curious] Zou jij op een boot willen wonen? | Would you like to live on a boat?',
      '[amused] De eenden zijn hier de baas. | The ducks are the boss here.'
    ]
  },
  tess: {
    sex: 'f',
    voice: 'qpYcCnnbKrqp5HBM19ou',
    lines: [
      '[cheerfully] Hoi! Ook al honger? | Hi! Are you hungry too?',
      '[excited] Je bent terug! Heb je kroketten mee? | You are back! Did you bring kroketten?',
      '[laughs] Snel, onder mijn jas! | Quick, under my coat!',
      '[screams] Aaah! Ben je gek? | Aaah! Are you crazy?',
      '[amused] Hij denkt alleen maar aan eten. | He only thinks about food.',
      '[whispers] Eigenlijk wil ik ook wel een kroket. | Actually, I want a kroket too.',
      '[enthusiastic] Die moeder daar had drie kinderen op één fiets! | That mum had three kids on one bike!',
      '[friendly] Rij je voorzichtig? | Will you ride carefully?'
    ]
  },
  wouter: {
    sex: 'm',
    voice: 'g5MYumTmZlFU9tYSmTp9',
    lines: [
      '[hopeful] Hé! Weet jij waar de snackbar is? | Hey! Do you know where the snack bar is?',
      '[hopeful] En? Heb je hem gevonden? | So? Did you find it?',
      '[thoughtful] In de snackbar is het droog. | It is dry in the snack bar.',
      '[shouts] Pas op, mijn broodje! | Watch out, my sandwich!',
      '[excited] Uit de muur! Eén euro erin, kroket eruit. | From the wall! One euro in, kroket out.',
      '[serious] Met mosterd. Nooit met ketchup. | With mustard. Never with ketchup.',
      '[sighs] Het is nog lang geen lunchtijd. | It is not lunchtime for a long time.',
      '[cheerfully] Eet er één voor mij! | Eat one for me!',
      '[hopeful] Jafar krijgt een kroket als hij hier een snackbar bouwt. | Jafar gets a kroket if he builds a snack bar here.'
    ]
  },
  maud: {
    sex: 'f',
    voice: 'D6MRWCKoavI2xUJXmaCb',
    lines: [
      '[cheerfully] Hoi! Heb je vijf minuutjes? | Hi! Do you have five minutes?',
      '[amused] Fijn dat je er weer bij bent. | Good that you joined us again.',
      '[sighs] Dan doen we het overleg maar online. | Then we will have the meeting online.',
      '[gasps] Hé! We zijn in gesprek! | Hey! We are talking!',
      '[serious] Even afstemmen. Kort, hoor. | Let us align. Just a short one.',
      '[cheerfully] Ik zet het in de agenda! | I will put it in the calendar!',
      '[thoughtful] Kunnen we dit niet mailen? | Can we not do this by email?',
      '[friendly] Goed gesprek. Dank je wel! | Good talk. Thank you!',
      '[sighs] Jafar leidt een team. Ik krijg hem nooit in een vergadering. | Jafar leads a team. I never get him into a meeting.'
    ]
  },
  stijn: {
    sex: 'm',
    voice: 'DYfqtQfWhbc1Z0SLiCWw',
    lines: [
      '[tired] Hoi. Red me van dit overleg. | Hi. Save me from this meeting.',
      '[whispers] Je bent terug. Neem me achterop. | You are back. Take me on the back.',
      '[relieved] Regen! Dan kunnen we stoppen. | Rain! Then we can stop.',
      '[panicked] Whoa! Ik leef nog! | Whoa! I am still alive!',
      '[sighs] Dit zou vijf minuten duren. | This would take five minutes.',
      '[whispers] We staan hier al sinds dinsdag. | We have been here since Tuesday.',
      '[sarcastic] Nog één actiepunt, zegt ze dan. | One more action point, she says then.',
      '[friendly] Geniet van je vrijheid! | Enjoy your freedom!',
      '[whispers] Als je Jafar ziet, vraag of zijn team nog plek heeft. | If you see Jafar, ask if his team has room for me.'
    ]
  },
  jet: {
    sex: 'f',
    voice: 'LKjktk79o744Wyu5bcuy',
    lines: [
      '[excited] Hé hoi! Wat een coole fiets! | Hey hi! What a cool bike!',
      '[excited] Je bent er weer! Yes! | You are back! Yes!',
      '[delighted] Plassen! Rij er doorheen! | Puddles! Ride through them!',
      '[screams] Aaah! Wegwezen! | Aaah! Get away!',
      '[giggles] Hij valt bijna in slaap. Kijk dan. | He almost falls asleep. Look.',
      '[curious] Hoe hard kan die fiets? | How fast can that bike go?',
      '[excited] Zullen we een wedstrijdje doen? | Shall we race?',
      '[cheerfully] Later! | See you!',
      '[excited] Bel eens! Nee, veel harder! | Ring your bell! No, much louder!'
    ]
  },
  arno: {
    sex: 'm',
    voice: 'eQIVHCAcQuAFeJps0K5l',
    lines: [
      '[surprised] Wacht even, er staat hier iemand met een fiets. | Wait, somebody with a bike is here.',
      '[amused] Ja, diezelfde fietser is er weer. | Yes, that same cyclist is back.',
      '[annoyed] Ik versta je niet, het regent hier! | I cannot hear you, it rains here!',
      '[shouts] Hé! Ik ben aan het bellen! | Hey! I am on the phone!',
      '[whispers] Ssst! Ik heb mijn baas aan de lijn. | Shh! I have my boss on the line.',
      '[frustrated] Ik sta al tien minuten in de wacht. Tien minuten! | I am on hold for ten minutes. Ten minutes!',
      '[sighs] Nee, de brug stond open. Alweer. | No, the bridge was open. Again.',
      '[apologetic] Sorry, ik kom zo bij je! | Sorry, one moment!'
    ]
  },
  nina: {
    sex: 'f',
    voice: 'L8qZJEV989Y3D0xnaVCa',
    lines: [
      '[apologetic] Sorry, ik ben even aan het bellen! | Sorry, I am on the phone!',
      '[amused] Ja, ik bel nog steeds. | Yes, I am still on the phone.',
      '[laughs] Ik ben te laat door de regen. Goed excuus, toch? | The rain made me late. Good excuse, right?',
      '[screams] Aaah! Ik bel je terug! | Aaah! I will call you back!',
      '[whispers] Ze denken dat ik al in de tram zit. | They think I am in the tram already.',
      '[hurried] Weet jij hoe laat het is? | Do you know what time it is?',
      '[nervous] Ik ben er bijna. Echt! | I am almost there. Really!',
      '[friendly] Mag ik achterop? Ik heb haast! | Can I ride on the back? I am in a hurry!'
    ]
  },
  julia: {
    sex: 'f',
    voice: 'jHohq0kt5W8MRWuIdNJ4',
    lines: [
      '[friendly] Momentje, hoor. Ik heb mijn moeder aan de lijn. | One moment. I have my mother on the line.',
      '[amused] Nee mam, dat is gewoon een fietser. | No Mum, that is just a cyclist.',
      '[sighs] Ja mam, ik heb een jas aan. | Yes Mum, I am wearing a coat.',
      '[gasps] Mam, wacht! Een gek op een fiets! | Mum, wait! Somebody crazy on a bike!',
      '[whispers] Ze belt elke dag. Elke dag! | She calls every day. Every day!',
      '[amused] Je moet de groeten hebben van mijn moeder. | My mother says hi to you.',
      '[curious] Zoek jij ook een huis? | Are you looking for a house too?',
      '[warmly] Bel je moeder ook eens, joh. | Call your mother some time.'
    ]
  },
  mina: {
    sex: 'f',
    voice: 'YkPO9WsdDjdqfDZ7Lo16',
    lines: [
      '[cheerfully] Salaam! Hoi! Alles goed met je? | Salaam! Hi! How are you? | سلام! خوبی؟',
      '[delighted] Je bent terug! Nu ben je familie. | You are back! Now you are family. | برگشتی! دیگه جزو خانواده‌ای.',
      '[amused] In Teheran regent het ook. Af en toe, uit beleefdheid. | It rains in Tehran too. Sometimes, to be polite. | تهران هم بارون میاد. گاهی، محض احترام.',
      '[screams] Vay! Kijk uit! | Vay! Look out! | وای! مواظب باش!',
      '[warmly] Heb je al gegeten? Nee? Kom eten! | Have you eaten? No? Come and eat! | غذا خوردی؟ نه؟ بیا بخور!',
      '[proudly] Jafar komt ook uit Iran. Wij zijn dus bijna beroemd. | Jafar is from Iran too. So we are almost famous. | جعفر هم ایرانیه. پس ما هم تقریباً معروفیم!',
      '[shocked] Ze eten hier om zes uur. Dat is nog middag! | They have dinner at six here. That is still the afternoon! | اینجا ساعت شش شام می‌خورن! شش که هنوز عصره!',
      '[warmly] Khodahafez! Dat is dag, maar dan mooier. | Khodahafez! It means bye, but it is nicer. | خداحافظ! همون بای خودمونه، ولی قشنگ‌تر.'
    ]
  },
  babak: {
    sex: 'm',
    voice: 'A61IUh0giTaWzZ84XQwV',
    lines: [
      '[warmly] Hallo, mijn vriend! Kom erbij! | Hello, my friend! Join us! | سلام رفیق! بیا پیش ما!',
      '[delighted] Daar is mijn beste vriend weer! | There is my best friend again! | بهترین رفیقم دوباره اومد!',
      '[relaxed] Regen! Goed voor de rijst. | Rain! Good for the rice. | بارون! برای برنج خوبه.',
      '[shouts] Ya Khoda! Remmen! | Ya Khoda! Brake! | یا خدا! ترمز!',
      '[mischievously] Wil je mijn fiets kopen? Speciale prijs, alleen voor jou. | Do you want to buy my bike? Special price, only for you. | دوچرخه‌م رو می‌خری؟ قیمت ویژه، فقط برای تو.',
      '[proudly] Jafar en ik spreken dezelfde taal. JavaScript. | Jafar and I speak the same language. JavaScript. | من و جعفر یه زبون داریم. جاوااسکریپت.',
      '[amused] Ik blijf vijf minuten. Dat is Perzisch voor twee uur. | I stay for five minutes. That is Persian for two hours. | پنج دقیقه می‌مونم. پنج دقیقه‌ی ایرانی، یعنی دو ساعت.',
      '[friendly] Groeten aan je hele familie! | Say hi to your whole family! | به همه‌ی خانواده سلام برسون!'
    ]
  },
  sara: {
    sex: 'f',
    voice: '5hqS4GXVKbfGPxgwzF8K',
    lines: [
      '[cheerfully] Salaam! Kom je ook iemand ophalen? | Salaam! Are you here to pick somebody up too? | سلام! تو هم اومدی دنبال کسی؟',
      '[happy] Hé, jij weer! Is jouw trein ook te laat? | Hey, you again! Is your train late too? | اِ، دوباره تویی! قطار تو هم دیر کرده؟',
      '[sighs] Regen. Nu komt de trein zeker niet. | Rain. Now the train will not come for sure. | بارون. دیگه قطار عمراً نمیاد.',
      '[screams] Vay! Mijn koffer! | Vay! My suitcase! | وای! چمدونم!',
      '[amused] Mijn tante komt logeren. Drie dagen, zegt ze. Ze heeft zes koffers. | My aunt comes to stay. Three days, she says. She has six suitcases. | خاله‌م داره میاد. می‌گه سه روز می‌مونه. شش تا چمدون داره!',
      '[impressed] Jafar heeft het hele station nagebouwd. Zonder vertraging! | Jafar rebuilt the whole station. Without a delay! | جعفر کل ایستگاه رو ساخته. اونم بدون تأخیر!',
      '[whispers] In haar koffer zit alleen eten. Alleen eten! | There is only food in her suitcase. Only food! | توی چمدونش فقط غذاست. فقط غذا!'
    ]
  },
  kian: {
    sex: 'm',
    voice: 'o6QzhlF9KpsEhddrGT5H',
    lines: [
      '[friendly] Hallo! Weet jij waar spoor vijftien is? | Hello! Do you know where platform fifteen is? | سلام! می‌دونی سکوی پونزده کجاست؟',
      '[amused] Ben je er nog? Wij ook. Al sinds gisteren. | Are you still here? We are too. Since yesterday. | هنوز اینجایی؟ ما هم همین‌طور. از دیروز!',
      '[relaxed] Regen maakt niet uit. Wij wachten binnen wel verder. | Rain is no problem. We can also wait inside. | بارون مهم نیست. می‌ریم تو منتظر می‌مونیم.',
      '[shouts] Hé! Pas op, broer! | Hey! Careful, brother! | هی! مواظب باش داداش!',
      '[proudly] Ik zei: ik ben er in vijf minuten. Dat was een uur geleden. | I said: I am there in five minutes. That was an hour ago. | گفتم پنج دقیقه‌ی دیگه می‌رسم. یه ساعت پیش بود.',
      '[proudly] Jafar werkt met Kubernetes. Ik werk met kebab. Die van mij ruikt beter. | Jafar works with Kubernetes. I work with kebab. Mine smells better. | جعفر با کوبرنتیز کار می‌کنه، من با کباب. مال من خوشبوتره.',
      '[friendly] Goede reis, broer! | Have a good trip, brother! | سفر بخیر داداش!'
    ]
  },
  leila: {
    sex: 'f',
    voice: 'G4jzGw3aUhKlAVnnIP7J',
    lines: [
      '[cheerfully] Salaam! Is de uitverkoop al begonnen? | Salaam! Did the sale start already? | سلام! حراج شروع شده؟',
      '[amused] Je bent terug! Heb je iets gekocht? | You are back! Did you buy something? | برگشتی! چیزی خریدی؟',
      '[cheerfully] Regen? Dan moeten we wel naar binnen. Wat jammer. | Rain? Then we must go inside. What a pity. | بارون؟ پس مجبوریم بریم تو. چه حیف!',
      '[gasps] Vay! Niet over mijn tassen! | Vay! Not over my bags! | وای! از روی کیف‌هام رد نشو!',
      '[confident] Ik kom maar voor één tas. Meer koop ik niet, echt niet. | I only came for one bag. I will not buy more, I promise. | فقط برای یه کیف اومدم. بیشتر نمیخرم، قول میدم.',
      '[excited] Zie je die jas in de etalage? Die roept mijn naam! | Do you see that coat in the window? It calls my name! | اون پالتوی پشت ویترین رو می‌بینی؟ داره صدام می‌زنه!',
      '[thoughtful] Jafar bouwde deze winkel. Ik hoop met korting. | Jafar built this store. With a discount, I hope. | جعفر این فروشگاه رو ساخته. کاش تخفیف هم می‌ذاشت!'
    ]
  },
  omid: {
    sex: 'm',
    voice: '6OyroPYQ2BraHn4kabaN',
    lines: [
      '[tired] Hallo, vriend. Heb jij een stoel voor mij? | Hello, my friend. Do you have a chair for me? | سلام رفیق. یه صندلی برای من نداری؟',
      '[hopeful] Je bent terug! Neem me mee. | You are back! Take me with you. | برگشتی! منو با خودت ببر.',
      '[relieved] Regen! Kunnen we nu naar huis? | Rain! Can we go home now? | بارون! حالا می‌شه بریم خونه؟',
      '[panicked] Ho! Ik kan niet rennen met deze tassen! | Whoa! I cannot run with these bags! | هی! با این همه کیف نمی‌تونم بدوم!',
      '[sighs] Eén minuutje, zei ze. Ik had toen nog geen baard. | One minute, she said. I had no beard then. | گفت یه دقیقه. اون موقع هنوز ریش نداشتم!',
      '[amused] Ik ken elke bank in deze winkel. Bij naam. | I know every bench in this store. By name. | همه‌ی نیمکت‌های این فروشگاه رو می‌شناسم. به اسم!',
      '[friendly] Rij maar door. Red jezelf! | Just ride on. Save yourself! | تو برو. خودتو نجات بده!'
    ]
  }
}

/**
 * The groups in the order of `placeObjects`, and their talks. A line is [place of the speaker in the cast, words].
 * The files have the place of the group, the talk and the line, like `talk-4-0-1.mp3`. A group with a `language` always
 * has its talks in that language, as '[mood] its words | English words'. To the visitor they speak like the others.
 * A group with a `place` { x, z } always stands there.
 */
export const GROUPS = [
  {
    cast: ['sanne', 'daan', 'ilse'],
    talks: [
      [
        [
          0,
          '[sarcastic] Ze noemen het een tuinhuis. [giggles] Het is een schuur. | They call it a garden house. [giggles] It is a shed.'
        ],
        [1, '[sighs] Een schuur voor tweeduizend per maand. | A shed for two thousand a month.']
      ],
      [
        [0, '[excited] Ik mag vanavond een huis bekijken! | I can visit a house tonight!'],
        [1, '[curious] Met hoeveel anderen? | With how many others?'],
        [0, '[sighs] Tachtig. | Eighty.']
      ],
      [
        [2, '[curious] Hoe groot is jouw kamer eigenlijk? | How big is your room, actually?'],
        [
          1,
          '[proudly] Als ik het bed opklap, kan de deur open. | If I fold up the bed, the door can open.'
        ]
      ],
      [
        [2, '[curious] Woont Jafar echt in dat huis? | Does Jafar really live in that house?'],
        [1, '[amused] Het is een 3D-model van een huis. | It is a 3D model of a house.'],
        [
          0,
          '[shocked] Dus zelfs in 3D is er niets te huur? | So even in 3D there is nothing to rent?'
        ]
      ]
    ]
  },
  {
    cast: ['femke', 'bas'],
    talks: [
      [
        [1, '[confused] Mijn fiets stond hier. Precies hier. | My bike was right here.'],
        [
          0,
          '[sarcastic] Dat zei je over de vorige ook. | That is what you said about the last one.'
        ]
      ],
      [
        [0, '[curious] Had je hem wel op slot gezet? | Did you lock it?'],
        [1, '[hesitant] Eh... met één slot. | Uh... with one lock.'],
        [0, '[sighs] Ach, Bas toch. | Oh, poor Bas.']
      ],
      [
        [1, '[excited] Daar! Dat is hem! | There! That is the one!'],
        [0, '[deadpan] Dat is een vuilnisbak. | That is a bin.']
      ],
      [
        [
          1,
          '[jealous] De fiets van Jafar wordt nooit gestolen. | Nobody ever steals the bike of Jafar.'
        ],
        [0, '[curious] Hoe doet hij dat? | How does he do that?'],
        [1, '[sighs] Hij heeft hem zelf geprogrammeerd. | He coded it himself.']
      ],
      [
        [0, '[curious] Waar is je nieuwe fiets? | Where is your new bike?'],
        [1, '[proudly] Heel goed verstopt. | Hidden very well.'],
        [0, '[amused] Je weet niet meer waar, hè? | You forgot where, right?'],
        [1, '[embarrassed] Nee. | Yes.']
      ]
    ]
  },
  {
    cast: ['noor', 'ruben', 'lars'],
    talks: [
      [
        [
          0,
          '[whispers] Hij deed melk in zijn glas, bij de lunch. | He put milk in his glass, with the lunch.'
        ],
        [
          1,
          '[shocked] En toen at hij zijn brood met mes en vork? | And then he ate his bread with a knife and fork?'
        ]
      ],
      [
        [1, '[serious] Is het nou patat of friet? | Is it patat or friet?'],
        [0, '[confident] Patat. | Patat.'],
        [2, '[shocked] Friet, natuurlijk! | Friet, of course!']
      ],
      [
        [2, '[curious] Wat eten we vanavond? | What do we eat tonight?'],
        [0, '[cheerfully] Stamppot! | Mashed potatoes with vegetables!'],
        [1, '[tired] Alweer stamppot? | Mashed potatoes again?']
      ],
      [
        [
          2,
          '[excited] Jafar gaf een praatje: automatiseer alles! | Jafar gave a talk: automate everything!'
        ],
        [1, '[hopeful] Ook het koken? | The cooking too?'],
        [0, '[deadpan] Dan brandt de server aan. | Then the server burns.']
      ]
    ]
  },
  {
    cast: ['eva', 'joost'],
    talks: [
      [
        [0, '[cheerfully] Morgen wordt het mooi weer. | The weather will be nice tomorrow.'],
        [1, '[sarcastic] Dat zeiden ze gisteren ook. | That is what they said yesterday.']
      ],
      [
        [
          0,
          '[amused] De trap is niet steil. Jij bent gewoon lang. | The stairs are not steep. You are just tall.'
        ],
        [
          1,
          '[annoyed] Ik stootte mijn hoofd op de tweede verdieping. [sighs] Twee keer. | I hit my head on the second floor. [sighs] Twice.'
        ]
      ],
      [
        [1, '[suspicious] Ik voelde een druppel. | I felt a drop.'],
        [0, '[laughs] Dat was een duif, Joost. | That was a pigeon, Joost.']
      ],
      [
        [
          0,
          '[impressed] Jafar heeft de regen hier zelf gemaakt. | Jafar made the rain here himself.'
        ],
        [
          1,
          '[deadpan] Hij woont in Nederland. Hij had genoeg voorbeelden. | He lives in the Netherlands. He had enough examples.'
        ]
      ]
    ]
  },
  {
    cast: ['lotte', 'thijs'],
    talks: [
      [
        [1, '[worried] Heb jij mijn fietssleutel gezien? | Have you seen the key of my bike?'],
        [0, '[amused] Ja, die zit nog in je slot. | Yes, it is still in your lock.']
      ],
      [
        [0, '[whispers] Is hij nou nog steeds aan het werk? | Is he still working?'],
        [1, '[amused] Nog één commit, zei hij. | One more commit, he said.'],
        [0, '[laughs] Dat zei hij om negen uur ook. | He also said that at nine.']
      ],
      [
        [1, '[curious] Ook een koffie? | Do you want a coffee too?'],
        [0, '[cheerfully] Altijd. | Always.'],
        [1, '[amused] Jij betaalt. | You pay.']
      ],
      [
        [
          1,
          '[impressed] Hij heeft Super Mario nagebouwd in React. | He rebuilt Super Mario in React.'
        ],
        [0, '[curious] Waarom? | Why?'],
        [1, '[deadpan] Het was maart. Het regende. | It was March. It rained.']
      ],
      [
        [
          0,
          '[whispers] Daar komt een recruiter! Doe normaal! | There comes a recruiter! Act normal!'
        ],
        [1, '[whispers] Wat moet ik zeggen? | What do I say?'],
        [
          0,
          '[whispers] Senior engineer. Leidt een team. Lacht om zijn eigen bugs. | Senior engineer. Leads a team. Laughs at his own bugs.'
        ]
      ]
    ]
  },
  {
    cast: ['anouk', 'sem', 'mees'],
    talks: [
      [
        [1, '[confident] Het regent niet. | It is not raining.'],
        [0, '[deadpan] Het regent altijd bijna. | It is always almost raining.']
      ],
      [
        [0, '[concerned] Heb je het niet koud? | Are you not cold?'],
        [1, '[stubborn] Nee hoor. Lekker fris. | Not at all. Nice and fresh.'],
        [2, '[whispers] Zijn lippen zijn blauw. | His lips are blue.']
      ],
      [
        [2, '[hopeful] Zullen we naar binnen gaan? | Shall we go inside?'],
        [1, '[confident] Welnee, het klaart zo op. | No way, it will clear up soon.']
      ],
      [
        [0, '[concerned] Sem, je bent helemaal blauw. | Sem, you are completely blue.'],
        [1, '[confident] Dat is mijn huisstijl. | That is my brand colour.'],
        [2, '[deadpan] Straks gaat hij in donkere modus. | Soon he goes into dark mode.']
      ]
    ]
  },
  {
    cast: ['iris', 'niels', 'fleur'],
    talks: [
      [
        [0, '[whispers] Toen zette hij het zo live. | Then he pushed it straight to production.'],
        [1, '[shocked] Op vrijdag? | On a Friday?'],
        [0, '[sighs] Op vrijdag. | On a Friday.']
      ],
      [
        [2, '[curious] Wat doet een server eigenlijk? | What does a server do, actually?'],
        [1, '[tired] Op dit moment? Niks. | At the moment? Nothing.']
      ],
      [
        [1, '[proudly] Alle tests zijn groen! | All tests are green!'],
        [0, '[suspicious] Hoeveel tests heb je? | How many tests do you have?'],
        [1, '[embarrassed] Eén. | One.']
      ],
      [
        [2, '[curious] Wat is Kubernetes? | What is Kubernetes?'],
        [
          1,
          '[proudly] Dan draait je website op veertig computers. | Then your website runs on forty computers.'
        ],
        [2, '[curious] En als hij stuk is? | And when it breaks?'],
        [0, '[deadpan] Dan is hij veertig keer stuk. | Then it is broken forty times.']
      ],
      [
        [
          1,
          '[impressed] Jafar maakte een tool die changelogs schrijft. | Jafar made a tool that writes changelogs.'
        ],
        [0, '[curious] Wat staat er dan in? | And what do they say?'],
        [
          1,
          '[deadpan] Dingen gerepareerd. Andere dingen kapot. | Fixed some things. Broke other things.'
        ]
      ]
    ]
  },
  {
    cast: ['roos', 'koen', 'gijs'],
    talks: [
      [
        [1, '[excited] Je kunt nu zwemmen in de gracht. | You can swim in the canal now.'],
        [
          0,
          '[sarcastic] Dat kan. [chuckles] Ik heb gezien wat ze eruit halen. | You can. [chuckles] I have seen what they pull out of it.'
        ]
      ],
      [
        [0, '[curious] Hoe koud is het water? | How cold is the water?'],
        [1, '[confident] Twaalf graden. Heerlijk! | Twelve degrees. Lovely!'],
        [2, '[deadpan] Hij heeft er drie seconden in gelegen. | He was in it for three seconds.']
      ],
      [
        [2, '[thoughtful] Daar drijft een stoel. | A chair floats there.'],
        [1, '[excited] Die kunnen we goed gebruiken! | We can use that!']
      ],
      [
        [1, '[excited] Ik vond een telefoon in de gracht! | I found a phone in the canal!'],
        [0, '[curious] Doet hij het nog? | Does it still work?'],
        [2, '[deadpan] Ja. Zijn moeder belde. | Yes. His mother called.']
      ]
    ]
  },
  {
    cast: ['merel', 'hugo'],
    talks: [
      [
        [
          1,
          '[proudly] We hebben de piano door het raam getild. | We moved the piano in through the window.'
        ],
        [0, '[curious] En de buren? | And the neighbours?'],
        [1, '[laughs] Die verkochten kaartjes. | They sold tickets.']
      ],
      [
        [0, '[curious] Past die bank wel door het raam? | Does that sofa fit through the window?'],
        [1, '[confident] Tuurlijk. | Of course.'],
        [0, '[amused] Dat zei je van de kast ook. | You also said that about the wardrobe.']
      ],
      [
        [1, '[confused] Welke doos is van de keuken? | Which box is for the kitchen?'],
        [0, '[sighs] Op alle dozen staat "diversen". | All boxes say "various".']
      ],
      [
        [
          1,
          '[tired] Ik tilde een bureau omhoog voor een programmeur. | I carried a desk upstairs for a programmer.'
        ],
        [0, '[curious] Had hij ook planten? | Did he have plants too?'],
        [1, '[amused] Eén. Van plastic. Die crasht niet. | One. Made of plastic. It never crashes.']
      ]
    ]
  },
  {
    cast: ['linde', 'pieter'],
    talks: [
      [
        [0, '[shocked] Eén koffie, vier euro tachtig. | One coffee, four euros eighty.'],
        [1, '[sarcastic] Dat is met uitzicht. | That is with the view.']
      ],
      [
        [1, '[friendly] Wil je er een koekje bij? | Do you want a cookie with it?'],
        [0, '[suspicious] Wat kost dat koekje? | How much is that cookie?']
      ],
      [
        [0, '[cheerfully] Zullen we de rekening delen? | Shall we split the bill?'],
        [1, '[amused] Jij had de taart. | You had the cake.']
      ],
      [
        [0, '[amused] De ober vroeg om een tip. | The waiter asked for a tip.'],
        [1, '[curious] En wat zei je? | And what did you say?'],
        [0, '[proudly] Nooit iets live zetten op vrijdag. | Never go live on a Friday.']
      ]
    ]
  },
  {
    cast: ['kees', 'jan'],
    talks: [
      [
        [0, '[nostalgic] Mijn oma is op die boot geboren. | My grandmother was born on that boat.'],
        [1, '[curious] Welke? | Which one?'],
        [0, '[deadpan] Die scheve. | The one that leans.']
      ],
      [
        [
          1,
          '[concerned] Kees, ligt jouw boot dieper dan gisteren? | Kees, is your boat lower than yesterday?'
        ],
        [0, '[relaxed] Dat hoort zo. | It is meant to be like that.']
      ],
      [
        [0, '[proudly] Ik heb een nieuwe motor gekocht. | I bought a new engine.'],
        [1, '[curious] Doet hij het? | Does it work?'],
        [0, '[hesitant] Hij is wel mooi. | It does look nice.']
      ],
      [
        [
          1,
          '[amused] Er reed weer een toerist in het water. | Another tourist rode into the water.'
        ],
        [0, '[concerned] En de fiets? | And the bike?'],
        [1, '[relieved] De fiets is gered. | They saved the bike.']
      ]
    ]
  },
  {
    cast: ['tess', 'wouter'],
    talks: [
      [
        [1, '[excited] Zullen we een broodje kroket halen? | Shall we get a kroket sandwich?'],
        [0, '[surprised] Het is tien uur in de ochtend. | It is ten in the morning.'],
        [1, '[hopeful] Dus... ja? | So... yes?']
      ],
      [
        [
          1,
          '[impressed] Kijk! Ze fietst met twee kinderen, een hond en een ladder. | Look! She rides with two kids, a dog and a ladder.'
        ],
        [0, '[laughs] En ze haalt mij nog steeds in. | And she still overtakes me.']
      ],
      [
        [0, '[serious] Ik ga vanaf nu gezond eten. | I will eat healthy from now on.'],
        [1, '[curious] En die stroopwafel dan? | And that stroopwafel?'],
        [0, '[confident] Morgen. Vanaf morgen. | Tomorrow. From tomorrow.']
      ],
      [
        [
          1,
          '[excited] Jafar maakte een tool voor je cv, met AI! | Jafar made a tool for your resume, with AI!'
        ],
        [0, '[curious] Wat staat er op jouw cv? | What does your resume say?'],
        [1, '[proudly] Kroketexpert. Tien jaar ervaring. | Kroket expert. Ten years of experience.']
      ]
    ]
  },
  {
    cast: ['maud', 'stijn', 'jet'],
    talks: [
      [
        [
          0,
          '[cheerfully] We moeten er even vijf minuutjes over praten. | We just need to talk about it for five minutes.'
        ],
        [1, '[tired] Dat zei je dinsdag ook. | You said that on Tuesday.']
      ],
      [
        [0, '[serious] Wie maakt de notulen? | Who takes the notes?'],
        [1, '[whispers] Niet kijken. Niet kijken. | Do not look. Do not look.'],
        [2, '[cheerfully] Stijn doet het! | Stijn will do it!']
      ],
      [
        [2, '[curious] Zijn we al klaar? | Are we done yet?'],
        [0, '[cheerfully] Bijna! Nog twaalf punten. | Almost! Twelve more points.']
      ],
      [
        [
          0,
          '[shocked] Het overleg van Jafar duurt maar vijf minuten! | The meeting of Jafar takes only five minutes!'
        ],
        [1, '[hopeful] Hoe dan? | How?'],
        [
          0,
          '[whispers] Iedereen staat buiten. In de regen. | Everybody stands outside. In the rain.'
        ],
        [2, '[excited] Geniaal! | Genius!']
      ]
    ]
  },
  {
    language: 'fa',
    cast: ['mina', 'babak'],
    talks: [
      [
        [
          0,
          '[curious] این همه راه اومدی آمستردام. اول از همه چی‌کار کردی؟ | You came all the way to Amsterdam. What did you do first?'
        ],
        [1, '[proudly] دنبال نون سنگک گشتم! | I looked for sangak bread!'],
        [0, '[laughs] خب، پیدا کردی؟ | So, did you find it?'],
        [1, '[sighs] نه. ولی سه تا دوچرخه پیدا کردم. | No. But I found three bikes.']
      ],
      [
        [1, '[warmly] بفرمایید، اول شما. | Please, after you.'],
        [0, '[warmly] نه، خواهش می‌کنم، اول شما. | No, please, after you.'],
        [1, '[insisting] امکان نداره! اول شما! | Impossible! After you!'],
        [0, '[sighs] تراموا رفت. | The tram has left.']
      ],
      [
        [0, '[curious] جعفر رو می‌شناسی؟ همون برنامه‌نویسه. | Do you know Jafar? The programmer.'],
        [
          1,
          '[excited] آره بابا! کل آمستردام رو توی مرورگر ساخته! | Of course! He built all of Amsterdam in the browser!'
        ],
        [0, '[disappointed] پس چرا یه چایخونه نذاشته؟ | Then why is there no tea house?'],
        [1, '[deadpan] گفته توی نسخه‌ی بعدی. | He said: in the next version.']
      ],
      [
        [1, '[shocked] اینجا چایی رو با شیر می‌خورن! | Here they drink tea with milk!'],
        [0, '[gasps] وای! قند چی؟ قند دارن؟ | Oh no! And sugar cubes? Do they have those?'],
        [1, '[sad] نه. فقط یه دونه بیسکویت. | No. Only one biscuit.'],
        [0, '[dramatic] زنگ بزن سفارت! | Call the embassy!']
      ],
      [
        [
          0,
          '[amused] مامانم پرسید هوای آمستردام چطوره. | My mum asked how the weather in Amsterdam is.'
        ],
        [1, '[curious] چی گفتی؟ | What did you say?'],
        [0, '[deadpan] گفتم ساعت چند؟ | I said: at what time?']
      ]
    ]
  },
  {
    language: 'fa',
    place: { x: 622, z: 140 },
    cast: ['sara', 'kian'],
    talks: [
      [
        [0, '[worried] قطار خاله‌م چرا نیومد؟ | Why did the train of my aunt not come?'],
        [
          1,
          '[confident] اومد. رفت. ما داشتیم چایی می‌خوردیم. | It came. It left. We were drinking tea.'
        ],
        [0, '[shocked] پس خاله‌م کو؟ | Then where is my aunt?'],
        [1, '[calm] الان دیگه رسیده آلمان. | She is in Germany by now.']
      ],
      [
        [1, '[tired] این چمدون چرا انقدر سنگینه؟ | Why is this suitcase so heavy?'],
        [
          0,
          '[proudly] پنج کیلو سبزی، دو کیلو پسته. | Five kilos of herbs, two kilos of pistachios.'
        ],
        [1, '[curious] لباس چی؟ | And clothes?'],
        [0, '[surprised] لباس؟ جا نشد! | Clothes? They did not fit!']
      ],
      [
        [
          0,
          '[impressed] جعفر گفته این شهر توی مرورگر اجرا می‌شه. | Jafar says that this city runs in a browser.'
        ],
        [1, '[worried] یعنی اگه پنجره رو ببنده چی؟ | So what if he closes the window?'],
        [0, '[whispers] هیس! بهش فکر نکن. | Shh! Do not think about it.']
      ]
    ]
  },
  {
    language: 'fa',
    place: { x: 50, z: 79.3 },
    cast: ['leila', 'omid'],
    talks: [
      [
        [0, '[excited] فقط یه دقیقه می‌رم تو. | I will go in for only one minute.'],
        [
          1,
          '[suspicious] یه دقیقه‌ی تو یا یه دقیقه‌ی ساعت؟ | One minute of yours, or one minute of the clock?'
        ],
        [0, '[amused] صندلی تاشو رو آوردی؟ | Did you bring the folding chair?'],
        [1, '[sighs] آوردم. | I did.']
      ],
      [
        [1, '[shocked] این کیف دو هزار یوروئه! | This bag is two thousand euros!'],
        [0, '[confident] ولی پنجاه درصد تخفیف داره. | But it is fifty percent off.'],
        [1, '[deadpan] پس نصفش رو بخر. | Then buy half of it.']
      ],
      [
        [0, '[excited] این عطر بوی بهار می‌ده! | This perfume smells like spring!'],
        [1, '[deadpan] قیمتش هم بوی قسط می‌ده. | And its price smells like a loan.'],
        [0, '[laughs] خسیس! | You are so stingy!']
      ]
    ]
  }
]

/** People who stand alone and speak into a phone, in the same form as the groups. */
export const CALLERS = [
  {
    cast: ['arno'],
    talks: [
      [
        [
          0,
          '[frustrated] Ik sta naast de gracht. [sighs] Nee, de andere gracht. | I am next to the canal. [sighs] No, the other canal.'
        ],
        [0, '[sarcastic] Ja. Die met de fietsen. | Yes. The one with the bikes.']
      ],
      [
        [0, '[nervous] Zeg maar dat de brug open stond. | Tell him the bridge was open.'],
        [0, '[mischievously] Het is altijd de brug. | It is always the bridge.']
      ],
      [
        [0, '[confused] Welke uitgang? | Which exit?'],
        [
          0,
          '[frustrated] Er zijn hier geen uitgangen. Dit is een straat! | There are no exits here. This is a street!'
        ]
      ],
      [
        [
          0,
          '[frustrated] Nee, ik wil geen mens. Geef me de robot terug! | No, I do not want a human. Give me the robot back!'
        ],
        [0, '[sad] De robot begreep me. | The robot understood me.']
      ]
    ]
  },
  {
    cast: ['nina'],
    talks: [
      [
        [0, '[cheerfully] Ik ben er bijna. | I am almost there.'],
        [0, '[whispers] Ik doe mijn schoenen aan. | I am putting on my shoes.']
      ],
      [
        [0, '[confident] Ja, ik zit al op de fiets! | Yes, I am on my bike already!'],
        [0, '[nervous] Dat geluid? Dat is... de wind. | That sound? That is... the wind.']
      ],
      [
        [0, '[apologetic] Begin maar vast zonder mij. | Just start without me.'],
        [0, '[shocked] Hoezo zijn jullie al klaar? | What do you mean, you are done already?']
      ],
      [
        [
          0,
          '[confident] Ja, ik zit in een vergadering met Jafar. | Yes, I am in a meeting with Jafar.'
        ],
        [0, '[whispers] Fietser! Doe alsof je Jafar bent! | Cyclist! Pretend that you are Jafar!']
      ]
    ]
  },
  {
    cast: ['julia'],
    talks: [
      [
        [
          0,
          '[hesitant] Het is een heel klein huis. [cheerfully] Maar wel diep. | It is a very small house. [cheerfully] But it is deep.'
        ],
        [0, '[sighs] Diep, mam. Niet goedkoop. | Deep, Mum. Not cheap.']
      ],
      [
        [0, '[sighs] Ja mam, ik eet genoeg groente. | Yes Mum, I eat enough vegetables.'],
        [0, '[embarrassed] Ketchup telt ook, toch? | Ketchup counts too, right?']
      ],
      [
        [0, '[amused] Nee mam, hij is gewoon een collega. | No Mum, he is just a colleague.'],
        [0, '[embarrassed] Mam! Niet zo hard! | Mum! Not so loud!']
      ],
      [
        [
          0,
          '[sighs] Nee mam, Jafar bouwt websites. Hij repareert geen printers. | No Mum, Jafar builds websites. He does not fix printers.'
        ],
        [0, '[defeated] Goed. Ik zal het hem vragen. | Fine. I will ask him.']
      ]
    ]
  }
]

/**
 * The voices of the people who walk and ride past. Each of them keeps one voice. The first two lines of
 * somebody who walks are for a bike on the pavement, the last two for a bike that comes straight to them.
 */
export const WALKERS = {
  walker1: {
    sex: 'm',
    voice: 'gdTrLNuwWUaxC0z5n1j7',
    lines: [
      '[shouts] Hé! Kijk uit! | Hey! Look out!',
      '[angry] De straat is daar, vriend! | The street is over there, friend!',
      '[panicked] Wow, wow, wow! | Whoa, whoa, whoa!',
      '[panicked] Rennen! Geen remmen! | Run! No brakes!'
    ]
  },
  walker2: {
    sex: 'f',
    voice: 'TuUL8QNimlzrTWC5Op2c',
    lines: [
      '[angry] Hallo! Dit is de stoep! | Hello! This is the pavement!',
      '[shouts] Gebruik je bel! | Use your bell!',
      '[screams] Aaah! Kijk uit! | Aaah! Look out!',
      '[panicked] Opzij! Ga opzij! | Move! Move aside!'
    ]
  },
  walker3: {
    sex: 'm',
    voice: '8S6mWXUItrAe2P8AlHsT',
    lines: [
      '[annoyed] Doe eens rustig, joh! | Take it easy, man!',
      '[sarcastic] Toerist! | Tourist!',
      '[panicked] Niet de fiets! Niet de fiets! | Not the bike! Not the bike!',
      '[shouts] Hé! Je hebt een hele straat! | Hey! You have a whole street!'
    ]
  },
  walker4: {
    sex: 'f',
    voice: '5pgkLSuItdAOUCjok3EW',
    lines: [
      '[angry] Ik heb hier koffie in mijn hand! | I have a coffee in my hand here!',
      '[angry] Fietsen doe je op de weg! | You ride on the road!',
      '[gasps] Help! Ik wilde alleen wandelen! | Help! I just wanted a walk!',
      '[shouts] Ben je helemaal gek? | Are you totally crazy?'
    ]
  },
  walker5: {
    sex: 'm',
    voice: 'rN2gFSK0c2RP1mgdpt69',
    lines: [
      '[angry] Hé! Dit is geen fietspad! | Hey! This is not a bike path!',
      '[annoyed] Afstappen, alsjeblieft! | Get off, please!',
      '[panicked] Aan de kant! | Move aside!',
      '[gasps] Jongen, jongen! | Boy, oh boy!'
    ]
  },
  walker6: {
    sex: 'f',
    voice: 'fhanKiMm3UwoLV7DVYQm',
    lines: [
      '[annoyed] Nou zeg! Netjes, hoor! | Well! How polite!',
      '[shouts] Hé! Hier lopen mensen! | Hey! People walk here!',
      '[screams] Iiieh! Remmen! | Eeek! Brake!',
      '[panicked] Blijf van me af! | Stay away from me!'
    ]
  }
}

/** People on a bike, when the visitor rides straight at them. */
export const RIDERS = {
  rider1: {
    sex: 'f',
    voice: '7kJ33vnB1HkX76L4U5km',
    lines: [
      '[angry] [speaking fast] Heb je gisteren leren fietsen?! | Did you learn to ride yesterday?!',
      '[angry] Hallo! Ik fiets hier! | Hello! I am riding here!',
      '[shouts] Rechts rijden! | Keep to the right!'
    ]
  },
  rider2: {
    sex: 'm',
    voice: 'lyMhRNSScIYS9YRQitfK',
    lines: [
      '[angry] Kijk uit je doppen! | Use your eyes!',
      '[angry] Hé! Rechts houden! | Hey! Keep to the right!',
      '[sarcastic] Lekker bezig, pannenkoek! | Good job, pancake!'
    ]
  },
  rider3: {
    sex: 'f',
    voice: 'XCOm4Hr4NoqIsKeVFU2y',
    lines: [
      '[angry] Hé, gek! Kijk eens uit! | Hey, crazy! Look out!',
      '[shouts] Blijf op je eigen helft! | Stay on your own side!',
      '[angry] Heb je geen ogen in je hoofd? | Do you have no eyes in your head?'
    ]
  },
  rider4: {
    sex: 'm',
    voice: '6kGjm3FeadxmRCkt22Pc',
    lines: [
      '[shouts] Kijk uit waar je fietst! | Watch where you are going!',
      '[angry] Ogen open, man! | Open your eyes, man!',
      '[angry] Ben je blind of zo? | Are you blind or something?'
    ]
  }
}

/**
 * What somebody hears next to a phone: the person at the other end, who does not stop. The files are `phone/0.mp3`
 * and so on. `make-voices.mjs` makes them sound like a phone line.
 */
export const PHONES = [
  {
    voice: 'EXAVITQu4vr4xnSDxMaL',
    text: '[cheerfully] So I said, no, not the blue one. The other blue one! [laughs] And then he just looks at me. ... Yes! Exactly! That is what I told her. ... No, no, wait, it gets better. He already painted the whole kitchen.'
  },
  {
    voice: 'JBFqnCBsd6RMkjVDRZzb',
    text: '[friendly] Right. Right. And did you try the other door? ... Okay, so where are you now? ... No, that is the wrong side of the water. [sighs] Listen, walk back to the bridge, and I will come and get you. ... The other bridge.'
  }
]

/** The words of a line in its own language, in English, and in Persian when it has them, each with its mood. */
const readLine = line => {
  const [, mood, words] = line.match(/^((?:\[[^\]]*\] )*)(.*)$/)
  const [own, en = own, fa] = words.split(' | ')
  return { own: mood + own, en: mood + en, fa: fa && mood + fa }
}
export const withoutMood = words => words.replace(/\[[^\]]*\] ?/g, '')

/** The words that the visitor sees. Dutch and Persian words have their meaning on the second line. */
export function captionOf(line, language) {
  const { own, en, fa = own } = readLine(line)
  const words = language === 'fa' ? fa : own
  return language === 'en' ? `“${withoutMood(en)}”` : `“${withoutMood(words)}”\n${withoutMood(en)}`
}

/**
 * `group` is the place in the groups. The people with a phone come after them. Without a line it is the name of
 * the whole talk.
 */
export const talkId = (...places) => ['talk', ...places].join('-')

/** An answer in `replies.js`: its file, its language and its words. The ones in Persian have their meaning after them. */
export function replyOf(line, name) {
  const { own } = readLine(line)
  const language = line.includes(' | ') ? 'fa' : 'en'
  return { id: `${language}/${name}`, language, text: own }
}

/** Every file with its voice and its words. */
export function allFiles() {
  const people = { ...PEOPLE, ...WALKERS, ...RIDERS }
  const groups = [...GROUPS, ...CALLERS]
  const own = Object.entries(people).flatMap(([name, { voice, lines }]) =>
    lines.map((line, i) => ({ id: `${name}-${i}`, voice, line }))
  )
  const talks = groups.flatMap(({ cast, talks, language }, group) =>
    talks.flatMap((lines, talk) =>
      lines.map(([speaker, line], i) => ({
        id: talkId(group, talk, i),
        voice: PEOPLE[cast[speaker]].voice,
        line,
        only: language
      }))
    )
  )
  const replies = [
    ...Object.entries(REPLIES).map(([name, { line, options }]) => ({
      id: `${name}-${line}`,
      voice: PEOPLE[name].voice,
      options
    })),
    ...TALK_REPLIES.map(({ speaker, options }, group) => ({
      id: talkId(group, 0),
      voice: PEOPLE[GROUPS[group].cast[speaker]].voice,
      options
    }))
  ]
  return [
    ...[...own, ...talks].flatMap(({ id, voice, line, only }) => {
      const { own, en, fa } = readLine(line)
      const all = only ? { [only]: own } : { nl: own, en, ...(fa && { fa }) }
      return Object.entries(all).map(([language, text]) => ({
        id: `${language}/${id}`,
        voice,
        language,
        text
      }))
    }),
    ...PHONES.map((phone, i) => ({ id: `phone/${i}`, language: 'en', isPhone: true, ...phone })),
    ...replies.flatMap(({ id, voice, options }) =>
      options.flatMap(([mine, then], i) => [
        { ...replyOf(mine, `${id}-me-${i}`), voice: VISITOR },
        { ...replyOf(then, `${id}-then-${i}`), voice }
      ])
    ),
    // The talk in the office
    ...visitFiles(),
    // The owners of the bikes and cars that the visitor takes
    ...theftFiles()
  ]
}

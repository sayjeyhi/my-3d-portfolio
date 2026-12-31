/** The ElevenLabs voice of the visitor. */
export const VISITOR = 'YUV6QMQkHFvJu0y8DX2t'

/**
 * What the visitor can answer to a line of a person: the place of that line in `PEOPLE`, and for each button
 * [the words of the visitor, what the person says then]. All of it is in English: when a visitor answers in
 * English, people in Amsterdam go on in English. With people from Iran the first answer is in Persian, as
 * '[mood] Persian words | English words', and then they go on in Persian. The files are `en/lotte-0-me-1.mp3` and `en/lotte-0-then-1.mp3`.
 */
export const REPLIES = {
  sanne: {
    line: 4,
    options: [
      [
        '[relaxed] Nah. Just passing through.',
        '[laughs] Good. One less person for my dream house!'
      ],
      ['[amused] I wish. You seen the prices?', '[sighs] Seen them? I have cried about them.']
    ]
  },
  daan: {
    line: 4,
    options: [
      [
        '[deadpan] It has one. The slow one.',
        '[laughs] That is all you need here. We have no hills.'
      ],
      ['[relaxed] My legs are the gears.', '[impressed] Strong answer. Respect!']
    ]
  },
  ilse: {
    line: 0,
    options: [
      ["[relaxed] Yes, ma'am. Best day all week.", '[warmly] Oh, how nice! Enjoy every minute.'],
      ['[tired] My back says no.', '[laughs] Then sit up straight, dear! Like the Dutch do.']
    ]
  },
  femke: {
    line: 5,
    options: [
      ['[deadpan] Lady, I have seen two hundred.', '[laughs] I know. That is the problem.'],
      ['[suspicious] What is it worth to you?', '[amused] One coffee. Without cake.']
    ]
  },
  bas: {
    line: 0,
    options: [
      [
        '[calm] Easy, man. This one is mine.',
        '[embarrassed] Sorry, sorry. I say that to everybody.'
      ],
      ['[amused] Depends. Is yours any good?', '[sad] No. It was terrible. But it was mine.']
    ]
  },
  noor: {
    line: 5,
    options: [
      ['[disgusted] With lunch? What am I, five?', '[laughs] Then half of this country is five!'],
      ['[relaxed] Sure. Goes well with a sandwich.', '[excited] See, Ruben? A normal person!']
    ]
  },
  ruben: {
    line: 0,
    options: [
      [
        '[hopeful] No. What is good around here?',
        '[excited] Apple pie, around the corner. Tell them Ruben sent you!'
      ],
      ['[relaxed] Had a gas station sandwich.', '[shocked] A what? No. No! We must save you.']
    ]
  },
  lars: {
    line: 4,
    options: [
      [
        '[confident] Watch and learn, kid.',
        '[excited] Yes! Do it! Please do not fall in the canal!'
      ],
      ['[deadpan] I like my teeth where they are.', '[laughs] Fair. Fair enough.']
    ]
  },
  eva: {
    line: 0,
    options: [
      ['[relaxed] Can not complain.', '[triumphant] You hear that, Joost? He is happy!'],
      ['[suspicious] Looks like rain to me.', '[sighs] Oh no. Not you too.']
    ]
  },
  joost: {
    line: 4,
    options: [
      ['[deadpan] That is a tiny cloud, man.', '[serious] They are all tiny. At first.'],
      ['[worried] How long do I have?', '[deadpan] Eleven minutes. Maybe ten.']
    ]
  },
  lotte: {
    line: 0,
    options: [
      [
        '[relaxed] Yeah. Is he any good?',
        '[cheerfully] Very good! Go see the projects, just straight ahead.'
      ],
      [
        '[amused] Just here for the bike ride.',
        '[laughs] That is how it starts. Then you hire him!'
      ]
    ]
  },
  thijs: {
    line: 7,
    options: [
      [
        '[impressed] It is something else, man.',
        '[proudly] Right? And you have not even seen the evening.'
      ],
      ['[deadpan] Too many bikes.', '[laughs] Says the man on a bike!']
    ]
  },
  anouk: {
    line: 0,
    options: [
      ['[confident] Do not need one.', '[amused] Everybody says that. Once.'],
      ['[relaxed] No. You got a spare?', '[laughs] In this city? Never give away your umbrella!']
    ]
  },
  sem: {
    line: 0,
    options: [
      ['[deadpan] You are shaking, buddy.', '[stubborn] That is... dancing. I am dancing.'],
      ['[relaxed] Feels like home.', '[impressed] Where do you live, in a fridge?']
    ]
  },
  mees: {
    line: 5,
    options: [
      ['[amused] Maybe when you are older.', '[shy] I am twenty-six.'],
      [
        '[relaxed] Sure. Bring it back in one piece.',
        '[happy] Really? This is the best day of my life!'
      ]
    ]
  },
  iris: {
    line: 0,
    options: [
      ['[deadpan] I turn it off and on again.', '[impressed] So you are a senior engineer!'],
      ['[relaxed] No. I work outside. Mostly.', '[sighs] Outside. I remember outside.']
    ]
  },
  niels: {
    line: 0,
    options: [
      [
        '[calm] Looking for Jafar.',
        '[friendly] Go to the canal and follow the signs. He is good. I checked his code.'
      ],
      ['[deadpan] Just looking for peace and quiet.', '[amused] In Amsterdam? Good luck with that.']
    ]
  },
  fleur: {
    line: 5,
    options: [
      [
        '[relaxed] First time. Not the last.',
        '[delighted] Yay! You have to take a boat. Promise me!'
      ],
      ['[amused] Is it that obvious?', '[giggles] A little. You stop for red lights.']
    ]
  },
  roos: {
    line: 0,
    options: [
      [
        '[deadpan] In that water? No, thank you.',
        '[laughs] Smart. You will live longer than Koen.'
      ],
      ['[confident] You first.', '[amused] Oh no. I only watch.']
    ]
  },
  koen: {
    line: 6,
    options: [
      ['[confident] Can? Yes. Will? No.', '[laughs] Ha! That is what my wife says too!'],
      ['[relaxed] Done worse for less.', '[excited] I like you! Tomorrow, seven in the morning!']
    ]
  },
  gijs: {
    line: 1,
    options: [
      ['[relaxed] One more. Then I am done.', '[amused] That is what they all say.'],
      ['[amused] You counting my laps?', '[deadpan] I have nothing else to do. I hold towels.']
    ]
  },
  merel: {
    line: 0,
    options: [
      ['[relaxed] Just visiting. Nice street.', '[proudly] Thank you! We keep it a secret.'],
      ['[amused] Thinking of moving in.', '[whispers] Wait until the trumpet stops. Then decide.']
    ]
  },
  hugo: {
    line: 0,
    options: [
      ['[relaxed] Sorry, man. Bad shoulder.', '[sighs] Everybody has a bad shoulder today.'],
      ['[suspicious] What is in it?', '[embarrassed] Books. Only books. A lot of books.']
    ]
  },
  linde: {
    line: 0,
    options: [
      ['[deadpan] Cheap? In this town?', '[laughs] Okay, okay. Less expensive, then.'],
      ['[relaxed] Follow the locals.', '[amused] I am a local! I am lost too!']
    ]
  },
  pieter: {
    line: 0,
    options: [
      ['[relaxed] I got all day.', '[warmly] Good. That is the right speed.'],
      ['[confident] Everything is a race.', '[amused] Then you win. Congratulations.']
    ]
  },
  kees: {
    line: 0,
    options: [
      [
        '[impressed] They are beautiful. You sail?',
        '[proudly] Fifty years! And I only sank twice.'
      ],
      ['[deadpan] That one is sinking, man.', '[relaxed] No, no. It is resting.']
    ]
  },
  jan: {
    line: 6,
    options: [
      ['[relaxed] Sounds like heaven to me.', '[amused] Wait for February. Then we talk again.'],
      ['[deadpan] I get seasick in a bathtub.', '[laughs] Then stay on the bike, my friend.']
    ]
  },
  tess: {
    line: 0,
    options: [
      ['[relaxed] I could eat.', '[excited] Kroketten! From the wall! Come on!'],
      ['[amused] It is ten in the morning.', '[laughs] You sound like me an hour ago.']
    ]
  },
  wouter: {
    line: 0,
    options: [
      ['[calm] Follow the smell, brother.', '[impressed] Wow. That is really good advice.'],
      ['[deadpan] Maybe eat a salad.', '[shocked] I will pretend that I did not hear that.']
    ]
  },
  maud: {
    line: 0,
    options: [
      ['[hurried] Not for a meeting.', '[cheerfully] It is not a meeting! It is a quick sync!'],
      ['[suspicious] Five real minutes?', '[hesitant] Well... five meeting minutes.']
    ]
  },
  stijn: {
    line: 0,
    options: [
      [
        '[whispers] Run. I will cover you.',
        '[whispers] You are a good man. I will not forget this.'
      ],
      ['[deadpan] Sorry, pal. Every man for himself.', '[sad] I understand. Go. Be free.']
    ]
  },
  jet: {
    line: 5,
    options: [
      ['[confident] Fast enough.', '[excited] Show me! Show me!'],
      ['[amused] Ask the last person I almost hit.', '[giggles] Okay, I will stand over there!']
    ]
  },
  arno: {
    line: 5,
    options: [
      [
        '[amused] Hang up, man. Live a little.',
        '[nervous] I can not. I am number two in the line!'
      ],
      ['[relaxed] At least there is music.', '[frustrated] The same song! Forty times!']
    ]
  },
  nina: {
    line: 5,
    options: [
      ['[relaxed] Time to go, I guess.', '[panicked] Oh no. Oh no, no, no!'],
      ['[deadpan] You are late.', '[laughs] I know that! But how late?']
    ]
  },
  julia: {
    line: 6,
    options: [
      [
        '[relaxed] No. I am good on the road.',
        '[amused] Mum, he lives on his bike! Yes. On his bike!'
      ],
      ['[curious] You got one?', '[laughs] A small one. You can stand in it. Almost.']
    ]
  },
  mina: {
    line: 4,
    options: [
      [
        '[polite] دست شما درد نکنه، سیرم. | Thank you, I am not hungry.',
        '[laughs] این شد یک بار! باید سه بار بگی نه! | That was one time! You have to say no three times!'
      ],
      ['[hopeful] What is on the table?', '[proudly] Ghormeh sabzi. You will never leave.']
    ]
  },
  babak: {
    line: 4,
    options: [
      [
        '[suspicious] چند می‌فروشی؟ | How much is it?',
        '[warmly] قابل نداره! [whispers] خب، هشتاد یورو. | For you, nothing! [whispers] Okay, eighty euros.'
      ],
      [
        '[amused] Man, I am sitting on a bike.',
        '[confident] Exactly. So you know how good they are!'
      ]
    ]
  },
  sara: {
    line: 0,
    options: [
      [
        '[friendly] نه، من فقط با دوچرخه دور می‌زنم. | No, I am only riding around on my bike.',
        '[excited] فارسی بلدی؟! بیا، پسته بخور! | You speak Persian?! Come, have some pistachios!'
      ],
      ['[relaxed] No. I do not trust trains.', '[laughs] Smart. We have been here since noon.']
    ]
  },
  kian: {
    line: 0,
    options: [
      [
        '[helpful] همون‌جاست که همه دارن می‌دون. | It is where everybody runs to.',
        '[laughs] دمت گرم داداش! ما که نمی‌دویم. | Thank you, brother! But we do not run.'
      ],
      ['[amused] Next to platform fourteen, I guess.', '[impressed] You should work here!']
    ]
  },
  leila: {
    line: 0,
    options: [
      [
        '[friendly] آره، از صبح شروع شده. زود برو! | Yes, it started this morning. Go quickly!',
        '[excited] وای، پس دیرم شد! فارسی هم که بلدی، دمت گرم! | Oh no, I am late then! And you speak Persian, thank you!'
      ],
      ['[deadpan] I hope not. I just got paid.', '[amused] Then you came at the right time!']
    ]
  },
  omid: {
    line: 0,
    options: [
      [
        '[sympathetic] صبور باش برادر. | Be patient, brother.',
        '[dramatic] ده ساله صبورم! | I have been patient for ten years!'
      ],
      ['[amused] Sit on my bike for a minute.', '[relieved] You are an angel. Drive. Drive now!']
    ]
  }
}

/**
 * What the visitor can say after the first talk of each group, in the order of `GROUPS`: who answers, and the
 * buttons as above. The files are `en/talk-4-0-me-1.mp3` and `en/talk-4-0-then-1.mp3`.
 */
export const TALK_REPLIES = [
  {
    speaker: 0,
    options: [
      [
        '[impressed] Two grand? Does it have a door?',
        '[sarcastic] Half a door. The other half is extra.'
      ],
      ['[relaxed] Sleep in a boat. It is cheaper.', '[sighs] It is not. I asked.']
    ]
  },
  {
    speaker: 1,
    options: [
      ['[calm] Look in the canal, man.', '[sad] I did. I found two others.'],
      ['[deadpan] Buy an ugly one. Nobody takes it.', '[embarrassed] That was the ugly one.']
    ]
  },
  {
    speaker: 1,
    options: [
      ['[amused] Knife and fork? That is a crime.', '[excited] Thank you! That is what I said!'],
      ['[relaxed] Let the man eat.', '[sighs] Fine. But I do not have to look.']
    ]
  },
  {
    speaker: 1,
    options: [
      ['[deadpan] I am with the grumpy one.', '[proudly] Finally. Somebody with eyes.'],
      ['[relaxed] Let her dream, man.', '[deadpan] I do. I just bring the umbrella.']
    ]
  },
  {
    speaker: 1,
    options: [
      ['[amused] Man, that bike will be gone by now.', '[panicked] Oh no. Lotte, hold my coffee!'],
      ['[relaxed] Happens to the best of us.', '[amused] Four times this week? I am the very best.']
    ]
  },
  {
    speaker: 0,
    options: [
      ['[deadpan] I felt a drop.', '[triumphant] Ha! You see, Sem? You see?'],
      ['[relaxed] Looks dry to me.', '[sarcastic] Great. Now there are two of them.']
    ]
  },
  {
    speaker: 0,
    options: [
      ['[amused] Brave man.', '[sighs] Brave? He is on holiday now.'],
      ['[relaxed] What could go wrong?', '[tired] Everything. Everything went wrong.']
    ]
  },
  {
    speaker: 1,
    options: [
      ['[curious] What did they pull out?', '[embarrassed] Bikes. A fridge. My phone.'],
      ['[deadpan] I will stay on the bike.', '[friendly] Your loss! The ducks love it.']
    ]
  },
  {
    speaker: 1,
    options: [
      ['[impressed] You did not drop it?', '[hesitant] Not all of it.'],
      ['[amused] Next time, sell popcorn too.', '[laughs] That is a business plan!']
    ]
  },
  {
    speaker: 0,
    options: [
      ['[impressed] For that money, I want the cup too.', '[whispers] It is already in my bag.'],
      ['[relaxed] It is a good view, though.', '[amused] True. Do not tell the waiter.']
    ]
  },
  {
    speaker: 0,
    options: [
      [
        '[curious] Has it always leaned like that?',
        '[relaxed] Only when my grandmother walked on this side.'
      ],
      ['[relaxed] Good place to be born.', '[nostalgic] The best. A bit wet.']
    ]
  },
  {
    speaker: 1,
    options: [
      ['[relaxed] Get the man his kroket.', '[delighted] You see, Tess? The people have spoken!'],
      ['[deadpan] It is always lunch somewhere.', '[impressed] That goes on my wall. Really.']
    ]
  },
  {
    speaker: 1,
    options: [
      ['[amused] Blink twice if you need help.', '[whispers] I am blinking. I am blinking!'],
      [
        '[relaxed] Five minutes is never five minutes.',
        '[tired] Thank you. Please write that down, Maud.'
      ]
    ]
  },
  {
    speaker: 1,
    options: [
      [
        '[nostalgic] آخ، گفتی سنگک! دلم خواست. | Oh, you said sangak! Now I want it.',
        '[excited] فارسی بلدی؟! بیا، با هم پیدا می‌کنیم! | You speak Persian?! Come, we will find it together!'
      ],
      ['[amused] Three bikes? Whose are they?', '[deadpan] In Amsterdam? Nobody knows.']
    ]
  },
  {
    speaker: 1,
    options: [
      [
        '[shocked] خاله‌تون رو فرستادین آلمان؟ | You sent your aunt to Germany?',
        '[relaxed] نگران نباش. با شش تا چمدون برمی‌گرده. | Do not worry. She will come back with six suitcases.'
      ],
      ['[curious] You look calm. What happened?', '[calm] We lost an aunt. It happens.']
    ]
  },
  {
    speaker: 1,
    options: [
      [
        '[amused] صندلی تاشو؟ حرفه‌ای هستی! | A folding chair? You are a professional!',
        '[proudly] ده سال تجربه، رفیق. | Ten years of experience, my friend.'
      ],
      ['[amused] Is that a folding chair, man?', '[tired] It is the best thing that I ever bought.']
    ]
  }
]

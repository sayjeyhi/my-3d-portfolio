/**
 * What people say to each other. `cast` is the sex of each speaker. A line is [number of the file
 * in `public/audio/talks`, place of the speaker in the cast, words].
 */
export const TALKS = [
  {
    cast: 'fm',
    lines: [
      [1, 0, '“They call it a garden house. It is a shed.”'],
      [2, 1, '“A shed for two thousand a month.”']
    ]
  },
  {
    cast: 'mf',
    lines: [
      [3, 0, '“My bike was right here.”'],
      [4, 1, '“That is what you said about the last one.”']
    ]
  },
  {
    cast: 'fm',
    lines: [
      [5, 0, '“He put milk in his glass, with the lunch.”'],
      [6, 1, '“And then he ate his bread with a knife and fork?”']
    ]
  },
  {
    cast: 'fm',
    lines: [
      [7, 0, '“We just need to talk about it for five minutes.”'],
      [8, 1, '“You said that on Tuesday.”']
    ]
  },
  {
    cast: 'fm',
    lines: [
      [9, 0, '“The stairs are not steep. You are just tall.”'],
      [10, 1, '“I hit my head on the second floor. Twice.”']
    ]
  },
  {
    cast: 'mf',
    lines: [
      [11, 0, '“It is not raining.”'],
      [12, 1, '“It is always almost raining.”']
    ]
  },
  {
    cast: 'fm',
    lines: [
      [13, 0, '“Then he pushed it straight to production.”'],
      [14, 1, '“On a Friday?”'],
      [15, 0, '“On a Friday.”']
    ]
  },
  {
    cast: 'mf',
    lines: [
      [16, 0, '“You can swim in the canal now.”'],
      [17, 1, '“You can. I have seen what they pull out of it.”']
    ]
  },
  {
    cast: 'mf',
    lines: [
      [18, 0, '“We moved the piano in through the window.”'],
      [19, 1, '“And the neighbours?”'],
      [20, 0, '“They sold tickets.”']
    ]
  },
  {
    cast: 'fm',
    lines: [
      [21, 0, '“One coffee, four euros eighty.”'],
      [22, 1, '“That is with the view.”']
    ]
  },
  {
    cast: 'mm',
    lines: [
      [23, 0, '“My grandmother was born on that boat.”'],
      [24, 1, '“Which one?”'],
      [25, 0, '“The one that leans.”']
    ]
  },
  {
    cast: 'mf',
    lines: [
      [26, 0, '“She rides with two kids, a dog and a ladder.”'],
      [27, 1, '“And she still overtakes me.”']
    ]
  }
]
/** What people say into a phone. */
export const CALLS = [
  {
    cast: 'm',
    lines: [
      [28, 0, '“I am next to the canal. No, the other canal.”'],
      [29, 0, '“Yes. The one with the bikes.”']
    ]
  },
  {
    cast: 'f',
    lines: [
      [30, 0, '“I am almost there.”'],
      [31, 0, '“...I am putting on my shoes.”']
    ]
  },
  {
    cast: 'f',
    lines: [
      [32, 0, '“It is a very small house. But it is deep.”'],
      [33, 0, '“Deep, Mum. Not cheap.”']
    ]
  },
  {
    cast: 'm',
    lines: [
      [34, 0, '“Tell him the bridge was open.”'],
      [35, 0, '“It is always the bridge.”']
    ]
  }
]
/** What people shout when the bike comes too close: [number of the file, sex, words]. */
export const ANGRY = [
  [36, 'm', '“Hé! Kijk uit!”'],
  [37, 'f', '“Use your bell!”'],
  [38, 'f', '“This is a pavement!”'],
  [39, 'm', '“Tourist!”'],
  [40, 'm', '“Doe eens rustig, joh!”'],
  [41, 'f', '“I have a coffee in my hand here!”']
]
/** What people shout when they run away from the bike. */
export const FRIGHT = [
  [42, 'm', '“Whoa, whoa, whoa!”'],
  [43, 'f', '“Aaah! Look out!”'],
  [44, 'm', '“Run! No brakes!”'],
  [45, 'f', '“Are you crazy?!”'],
  [46, 'm', '“Not the bike! Not the bike!”'],
  [47, 'f', '“Help! I just wanted a walk!”'],
  [48, 'm', '“Hey! You have a whole street!”'],
  [49, 'f', '“Get away from me!”']
]
/** What cyclists shout when the bike comes straight to them. */
export const RIDERS = [
  [50, 'm', '“Hey! Keep to the right!”'],
  [51, 'f', '“Hello?! I am riding here!”'],
  [52, 'm', '“Watch where you are going!”'],
  [53, 'f', '“Did you learn to ride yesterday?”'],
  [54, 'm', '“Open your eyes, man!”'],
  [55, 'f', '“Stay in your own lane!”'],
  [56, 'm', '“Kijk uit je doppen!”'],
  [57, 'f', '“Hé, gek! Rechts rijden!”']
]

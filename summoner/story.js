/* Story text and choices: prologue, Act 1 and Act 2. No DOM.
   Pages: { art: [art keys], kicker, title, body: [short paragraphs] }.
   Choice effects are ';'-separated tags:
     pack:<id>      opens that themed pack for the rest of the run
     card:<id>      puts that card in the deck (a pack card, or a sim.js card)
     hp:+N          more Summoner health for this act
     lose:<id|any>  takes one such card (or a random one) out of the deck
     flag:<name>    remembered for later story and battles (flag:redhook_powder, flag:defied, flag:silent, flag:spared_witch;
                    Act 2: flag:turncoat, flag:clan_silver, flag:marshal_guns)
   Pack cards carry `need`: how many times that culture's pack must be chosen before the card can appear.
   Wayfolk cards use `need` as the number of times she has chosen the Wayfolk. Names are working names. */
const STORY = {
  prologue: [
    { art: ['summoner'], kicker: 'Prologue', title: 'After the Split', body: [
      'The first age is over. The Concord fell on itself, and the head of the gods broke the land of Erde in his anger.',
      'The gods took their peoples and went. What was left of the world walked: whole towns on the roads, carrying what they could.' ] },
    { art: ['banner'], kicker: 'Prologue', title: 'The Ban', body: [
      'Where the rivers meet, Aldrath the First raised his city and spoke for all the gods. Magic in the hands of men had ruined the first age.',
      'From now on it belongs to the few each god claims. Everyone else must put it down. Those who will not, will hang.' ] },
    { art: ['summoner', 'mercy'], kicker: 'Prologue', title: 'The healer', body: [
      'You were a field healer in the refugee camps. Clean water, clean cloth, a steady voice. It was rarely enough.',
      'One night a boy died under your hands, and you would not let go. You called his name, again and again, long after it made sense.' ] },
    { art: ['summoner', 'mercy'], kicker: 'Prologue', title: 'Merrith answers', body: [
      'Someone answered. A woman with a candle knelt beside you: Merrith the Merciful, the thirteenth god, the kindest of them.',
      '"You call, and you do not stop calling," she said. "Then I claim you. Keep calling. People will come."' ] },
    { art: ['summoner', 'rally'], kicker: 'Prologue', title: 'The call', body: [
      'Your gift is not fire. It is a call. The tired and the frightened hear it and pick up a spear, and stand beside you.',
      'And sometimes, faint as breath on glass, the dead you loved answer too. Merrith lends them back to you, for a while.' ] },
    { art: ['adam', 'summoner'], kicker: 'Prologue', title: 'The soldier at the waystone', body: [
      'At a waystone on the old Concord road you find a soldier keeping the refugees moving. Grey beard, old scars, a soldier\'s patience.',
      'The Wayfolk call him Adam: the first man, the one who stands in front. He looks at your candle-mark and nods. "Hers too, then. Good."' ] },
  ],

  training: { place: 'The waystone camp', title: 'First drill', foes: ['dummy', 'sparring'],
    tests: 'Cards, picks and the camera, with nothing that can truly hurt you',
    before: [
      { art: ['adam', 'militia'], kicker: 'Training', title: 'First drill', body: [
        'Farmers, carters and a baker with a borrowed spear. Adam has set up straw targets and a few old soldiers willing to take a beating.',
        '"Call them," he says. "Choose who answers first, then watch. You win a fight before it starts."' ] } ],
    after: [
      { art: ['adam', 'summoner'], kicker: 'Training', title: 'They will do', body: [
        'The straw men are in pieces and the sparring soldiers are laughing, rubbing their bruises.',
        '"They will do," Adam says. "They came when you called. That is the hard part." Tomorrow the caravans leave for the city.' ] } ] },

  acts: [
    { id: 'ban', name: 'Act 1: The Ban', era: 'Early second age',
      intro: [
        { art: ['summoner', 'adam'], kicker: 'Act 1', title: 'The Ban', body: [
          'Aldrath rises where the Aldwater meets the Stillwater: scaffolds, cranes, new walls of pale stone. Everyone on the road is walking towards it.',
          'Where there are crowds of the desperate, there are wolves with two legs.' ] },
        { art: ['militia', 'archer'], kicker: 'Act 1', title: 'The roads', body: [
          'You walk with the caravans: refugees of every people, Wayfolk most of all. Your volunteers grow by a few at every camp.',
          'Claimed of other gods ride past, hunting outlaw magic for the Ban. They nod to you and ride on. A claimed of Merrith is within the law.' ] },
        { art: ['adam'], kicker: 'Act 1', title: 'Smoke ahead', body: [
          'On the third morning there is smoke on the Concord road, and a cart on its side.',
          'Adam loosens his sword. "Bandits. They wait where the road is narrow and the people are tired." He walks to the front. He always does.' ] } ],

      battles: [
        { id: 'road', place: 'The Concord road', boss: 'Sallow Jack', bossArt: 'bandit_chief', foes: ['bandit', 'raider_bow'],
          tests: 'Learning your picks',
          before: [
            { art: ['bandit_chief'], kicker: 'Battle 1', title: 'The narrow road', body: [
              'Sallow Jack takes a toll in coin, in food, in daughters. His men wait in the ditches with knives and hunting bows.',
              'The caravan is behind you. There is nowhere for it to go.' ] } ],
          after: [
            { art: ['adam', 'militia'], kicker: 'Victory', title: 'The road is open', body: [
              'Jack runs into the trees with what is left of his men. The carts roll on.',
              'An old Wayfolk woman presses bread into your volunteers\' hands, one by one, and calls each of them by name.' ] } ] },

        { id: 'ford', place: 'Tollford', boss: 'Captain Osric Vane', bossArt: 'deserter', foes: ['deserter', 'raider_bow'],
          tests: 'Reaching enemy supports',
          before: [
            { art: ['deserter'], kicker: 'Battle 2', title: 'The toll at Tollford', body: [
              'The old toll on the Aldwater ford is held by deserters from a war that ended with the world. Their captain still wears his rank.',
              'Shields hold the ford. Crossbows behind them shoot anyone who tries to cross without paying.' ] },
            { art: ['adam'], kicker: 'Battle 2', title: 'Adam knows the type', body: [
              '"Soldiers with no one left to give orders," Adam says. "I have been one." He does not say when.',
              '"Get past the shields. The bows are the ones killing people."' ] } ],
          after: [
            { art: ['adam', 'deserter'], kicker: 'Victory', title: 'The ford is free', body: [
              'Vane yields his sword to Adam, not to you. Adam hands it straight back to you.',
              'The deserters\' wounded lie by the millrace, and nobody knows what to do with them.' ] } ] },

        { id: 'keep', place: 'Redhook Keep', boss: 'Gorran Redhook', bossArt: 'brute_h', foes: ['bandit', 'raider_bow', 'brute_h'],
          tests: 'Protecting yourself',
          before: [
            { art: ['brute_h'], kicker: 'Battle 3', title: 'The keep over the Rede', body: [
              'A broken Concord keep watches the Rede where it meets the Aldwater. Gorran Redhook\'s raiders hook barges from its walls.',
              'They know the goat paths down the cliff. They will come round the side, for you.' ] } ],
          after: [
            { art: ['summoner', 'militia'], kicker: 'Victory', title: 'Chains on the floor', body: [
              'In the keep\'s cellars you find the barge crews, chained. Among the stolen goods: bundles of herbs, bone charms, a hedge-witch\'s things.',
              'A note pinned to them: "Sold to the Open Hand."' ] } ] },

        { id: 'barrows', place: 'The Kingsbarrows', boss: 'Father Callow, the witch-priest', bossArt: 'witch_priest', foes: ['cultist', 'bandit', 'brute_h'],
          tests: 'Everything together',
          before: [
            { art: ['witch_priest'], kicker: 'Battle 4', title: 'The Open Hand', body: [
              'The Open Hand say the gods are rationing the rain. Magic belongs to everyone, and they will take it back from the Concord dead.',
              'Their witch-priest, Father Callow, works his spells among the old governors\' tombs.' ] },
            { art: ['adam', 'summoner'], kicker: 'Battle 4', title: 'Something is wrong here', body: [
              'The air over the barrows is thick and tastes of pennies. Your volunteers whisper and won\'t say why.',
              'Adam spits. "Whatever he is doing, it should not be done. End it."' ] } ],
          after: [
            { art: ['summoner'], kicker: 'Victory', title: 'Grey haze', body: [
              'Father Callow falls among the tombs, and the spells he spent do not leave with him.',
              'A grey haze rises where he lies, thin as breath, and it does not blow away.' ] } ] },
      ],

      events: [
        { title: 'Hollin\'s waystone', art: ['summoner', 'militia'],
          text: 'At a waystone of Hollin the Wayfarer, a Wayfolk caravan is camped: drovers, pedlars, a hundred children. They ask you to walk with them to the city. Behind you, Jack\'s carts still hold powder and iron.',
          choices: [
            { label: 'Walk with the Wayfolk', gain: 'Opens the Wayfolk pack. Wayfolk Skirmishers join your deck. But the powder stays on the road: Redhook\'s raiders take it, and an extra enforcer fights for him.',
              pack: 'wayfolk', lean: null, effect: 'pack:wayfolk;card:wayfolk_skirmishers;flag:redhook_powder' },
            { label: 'Haul the powder to Aldrath\'s engineers', gain: 'Opens the Ferrin cards. A Gun Crew joins your deck. But the caravan walks on alone and is ambushed: one Spears card leaves your deck.',
              pack: 'ferrin', lean: null, effect: 'pack:ferrin;card:tech_gun_crew;lose:militia' } ] },

        { title: 'The wounded by the millrace', art: ['summoner', 'mercy'],
          text: 'An Ilvari girl, blue ink on her hands, kneels over the deserters\' wounded, and her hands glow faintly green. Hedge magic, outlawed. A Wayfolk drover tells you he knows the goat paths round Redhook Keep.',
          choices: [
            { label: 'Let her heal them, and keep watch for the claimed', gain: 'Opens the Ilvari cards. A Hedge Charm joins your deck. Outlaw magic spent beside you: \u221210 health for this act.',
              pack: 'ilvari', lean: null, effect: 'pack:ilvari;card:magic_hedge_charm;hp:-10' },
            { label: 'Stop her, and take the drover\'s road instead', gain: 'Opens the Wayfolk pack. Caravan Guards join your deck. The wounded die by the millrace, and one of your volunteers walks away: you lose a random card.',
              pack: 'wayfolk', lean: null, effect: 'pack:wayfolk;card:wayfolk_caravan;lose:any' } ] },

        { title: 'Hangman\'s Rise', art: ['summoner', 'adam'],
          text: 'Within sight of the new city, the gods\' own claimed have built the Ban\'s first gallows. An Ilvari hedge-witch, blue ink on her arms, waits for the rope; she healed a village for ten years. A claimed of Ostrak offers powder and engineers against the Open Hand, if you stand aside.',
          choices: [
            { label: 'Cut her down and run', gain: 'Opens the Ilvari cards. The Hedge-Witch joins your deck. The gods\' claimed will remember: two of them join Father Callow against you.',
              pack: 'ilvari', lean: null, effect: 'pack:ilvari;card:magic_hedge_witch;flag:defied;flag:spared_witch' },
            { label: 'Stand with the law and the engineers', gain: 'Opens the Ferrin cards. An Engineers\' Barricade joins your deck. She hangs while you watch. Merrith goes silent: Adam learns nothing from your next win.',
              pack: 'ferrin', lean: null, effect: 'pack:ferrin;card:tech_barricade;flag:silent' } ] },
      ],

      outro: [
        { art: ['summoner', 'adam'], kicker: 'Act 1', title: 'Spent magic', body: [
          'The haze over the barrows is still there the next day, lying in the low places like water. Birds will not fly through it.',
          'Merrith\'s voice is quiet in you. "When a claimed spends magic, it comes home to their god, like rain to the sea," she says. "His had no god to go home to. So where did it go?"' ] },
        { art: ['adam', 'militia'], kicker: 'Act 1', title: 'The years roll on', body: [
          'The roads grow safe. Aldrath grows tall. The Ban holds, and Hangman\'s Rise is busy.',
          'In the west, the Ruadhan and the heartland lords begin to quarrel over the fords of the Rede. Adam sharpens his sword. "Here we go again."' ] } ] },

    { id: 'fords', name: 'Act 2: The Ford Wars', era: 'A century of war',
      intro: [
        { art: ['summoner'], kicker: 'Act 2', title: 'The first death', body: [
          'Years later, a quarrel at a ford on the Concord road. A crossbow bolt meant for someone else. You fall in the mud with your hand still raised to call.',
          'The dark is quiet. It is the first quiet you have known since the boy.' ] },
        { art: ['mercy'], kicker: 'Act 2', title: 'Merrith will not let go', body: [
          'A candle comes into the dark. "No," Merrith says, to no one in particular. No god has ever moved a soul. She does not stop to ask whom she should ask.',
          'Across the Rede, in the Redwold, a Ruadhan beast-tamer called Aine lies dying of a fever. Merrith pours you into her like water into a cup.' ] },
        { art: ['summoner', 'hound'], kicker: 'Act 2', title: 'A stranger\'s hands', body: [
          'You wake tall, red-haired, with a stranger\'s scars and a war hound licking your fingers. Aine\'s clan weeps for joy. You do not know their names.',
          'Merrith\'s voice is there, but softer, as if from the next room. "Something of me stayed with you," she says. "It is nothing. Sleep."' ] },
        { art: ['adam', 'knight'], kicker: 'Act 2', title: 'A shield for the lords', body: [
          'Adam buried you by Hollin\'s waystone. Then the heartland lords asked for a shield at the fords of the Rede, and he went. Some god or king always asks. He always goes.',
          'Now he stands in their line in a borrowed surcoat, across the water from the Redwold.' ] },
        { art: ['adam', 'summoner'], kicker: 'Act 2', title: 'Across the ford', body: [
          'The lords\' army comes for the villages on the Ruadhan bank. You call the frightened herders to you, and they come.',
          'In the lords\' front rank, a grey-bearded man stops. He does not know this face. He knows the call. He drops the lords\' colours in the river and wades across, alone, under their crossbows.',
          '"You took your time," he says. His voice breaks on it. "So did you," you tell him.' ] } ],

      battles: [
        { id: 'fords', place: 'The fords of the Rede', boss: 'Ser Edric Vantal, knight-captain', bossArt: 'b_lordknight', foes: ['f_knight', 'f_pike', 'f_levy'],
          tests: 'Breaking a shield line',
          before: [
            { art: ['b_lordknight'], kicker: 'Battle 1', title: 'The knight-captain', body: [
              'Ser Edric Vantal came from the eastern isles with a charter and a sword. The Rede\'s fords are his by Maelis\'s law, he says, and so is the deserter.',
              'Aurelan knights in lacquered steel lead the way. Behind them come pikes, and behind the pikes, Wayfolk levies who were farmers a month ago.' ] },
            { art: ['adam'], kicker: 'Battle 1', title: 'The men he stood with', body: [
              '"I know their drill," Adam says. "The knights hold, the pikes push, the levies run if no one stops them."',
              'He does not say he ate with them last night. He does not need to.' ] } ],
          after: [
            { art: ['adam', 'summoner'], kicker: 'Victory', title: 'The ford runs red', body: [
              'Vantal\'s knights fall back across the water, carrying their captain. The levies throw down their pikes and simply walk home.',
              'That night Adam sits a little apart, cleaning a sword that is clean already. He keeps looking at your face, as if it were a word he cannot quite read.' ] } ] },

        { id: 'leap', place: 'Brannoch\'s Leap', boss: 'Cathal of Dun Brannoch, war-chief', bossArt: 'b_warchief', foes: ['f_warrior', 'f_hound'],
          tests: 'Facing fast flankers',
          before: [
            { art: ['b_warchief'], kicker: 'Battle 2', title: 'Aine\'s brother', body: [
              'Cathal, Aine\'s brother, leads the clan\'s war-band. He has watched his sister forget his name, his songs, the way she held a hound.',
              'He has seen her shelter Aurelan wounded, and walk beside a lords\' man. "That is not my sister," he tells the clan. "That is a witch wearing her."' ] },
            { art: ['summoner', 'b_warchief'], kicker: 'Battle 2', title: 'The cliff of the first horse', body: [
              'He meets you at Brannoch\'s Leap, where the Ruadhan say their god tamed the first horse. His hounds come round the rocks first. They are Aine\'s hounds. They do not know you either.',
              'Merrith says nothing at all.' ] } ],
          after: [
            { art: ['summoner', 'b_warchief'], kicker: 'Victory', title: 'His sister\'s hands', body: [
              'Cathal falls at the cliff\'s edge. He holds your hand as he dies, Aine\'s hand, and cannot tell which of you he is holding.',
              'Afterwards Adam stands beside you a long time, not touching you, close enough that you could lean. You do not lean. Not yet.' ] } ] },

        { id: 'copper', place: 'Copperhythe', boss: 'Gun-master Varga Coalbrand', bossArt: 'b_gunmaster', foes: ['f_gunner', 'f_warrior'],
          tests: 'Surviving long-range guns',
          before: [
            { art: ['b_gunmaster'], kicker: 'Battle 3', title: 'Guns for everyone', body: [
              'In the Kingsteeth foothills the Ferrin have dug Copperhythe: ore, coal, smoke, and smithies that never cool. They came to arm the Ford Wars, and they arm both sides.',
              'Gun-master Varga Coalbrand has a new barrel to prove. Your villages are as good a target as any.' ] },
            { art: ['adam'], kicker: 'Battle 3', title: 'Under the guns', body: [
              'Ruadhan sell-swords guard the gun pits for Ferrin silver. The barrels outrange anything you can call.',
              '"Get close," Adam says. "Guns are slow. People are not."' ] } ],
          after: [
            { art: ['adam', 'b_gunmaster'], kicker: 'Victory', title: 'The iron hand', body: [
              'A barrel bursts as Adam reaches it. He walks out of the smoke without his left hand, and he does not die, because he cannot.',
              'Varga, beaten, has her smiths fit him an iron one, gears and leather. He flexes it. "First piece of me that is not me," he says, quietly.' ] } ] },

        { id: 'trench', place: 'The Trenchworks', boss: 'Lord-Marshal Severin Hale', bossArt: 'b_marshal', foes: ['f_knight', 'f_gunner', 'f_pike'],
          tests: 'Everything together',
          before: [
            { art: ['b_marshal'], kicker: 'Battle 4', title: 'The Old Front', body: [
              'The decades pass. Neither side can win in the open, so both sides dig. Trenches cross the fields between the heartland and the Redwold; tunnels run under them.',
              'Gunhill rises, packed with Ferrin guns. Fort Cinder is going up, stone by stone.' ] },
            { art: ['adam', 'summoner'], kicker: 'Battle 4', title: 'The Lord-Marshal', body: [
              'Aine\'s red hair is grey now. Lord-Marshal Severin Hale commands the lords\' whole front. He means to break the Ruadhan line through the villages you have kept alive for forty years.',
              '"Every war ends in a ditch," Adam says. "This one started in one."' ] } ],
          after: [
            { art: ['summoner', 'b_marshal'], kicker: 'Victory', title: 'Holding the line', body: [
              'Hale\'s push dies in the mud of the Trenchworks. He pulls back behind Gunhill\'s guns, and the line does not move. It will not move for years.',
              'Your villages are still standing. There is nowhere left to plant.' ] } ] },
      ],

      events: [
        { title: 'Prisoners on the ford', art: ['summoner', 'militia'],
          text: 'On the Ruadhan bank, herders whose barns Vantal burned want somewhere to go. On the other bank, wounded Aurelan knights and their Wayfolk levies wait to see what you will do with them. Some of your own volunteers are cousins of those levies.',
          choices: [
            { label: 'Take the Ruadhan herders in', gain: 'Opens the Ruadhan pack. War Hounds join your deck. Your Wayfolk volunteers will not turn on their cousins: they go home with the levies, and one Spears card leaves your deck.',
              pack: 'ruadhan', lean: null, effect: 'pack:ruadhan;card:ruadhan_hounds;lose:militia' },
            { label: 'Spare the knights and keep their banner', gain: 'Opens the Aurelan pack. A Field Banner joins your deck. But the clans see Aurelan colours over your camp: two more packs of hounds run with Cathal at the Leap.',
              pack: 'aurelan', lean: null, effect: 'pack:aurelan;card:aurelan_banner;flag:turncoat' } ] },

        { title: 'The vigil at the Leap', art: ['summoner', 'b_warchief'],
          text: 'Cathal\'s clan has come to take him home. They will keep Brannoch\'s vigil if you keep it with them, and bind yourself to them in blood. Cathal\'s war-chest of Redwold silver sits unclaimed, and the Ferrin of Copperhythe will sell guns to anyone who pays.',
          choices: [
            { label: 'Keep the vigil and take the bond', gain: 'Opens the Ruadhan pack. Ruadhan Riders join your deck. The bond is cut into your palm and paid in blood: −15 health for this act.',
              pack: 'ruadhan', lean: null, effect: 'pack:ruadhan;card:ruadhan_riders;hp:-15' },
            { label: 'Take the silver to Copperhythe', gain: 'Opens the Ferrin cards. A Gun Crew joins your deck. But the gun-master takes your silver and sells the clans\' enemies more guns: two extra gunners fight for her at Copperhythe.',
              pack: 'ferrin', lean: null, effect: 'pack:ferrin;card:tech_gun_crew;flag:clan_silver' } ] },

        { title: 'Two offers in the smoke', art: ['adam', 'b_gunmaster'],
          text: 'Varga\'s smiths will build you clockwork guns, as they build them for everyone. A herald of the Lord-Marshal brings a Steward\'s charter: peace on your villages, sealed in Maelis\'s name, if your Ruadhan volunteers lay down their arms.',
          choices: [
            { label: 'Buy the Ferrin guns', gain: 'Opens the Ferrin cards. A Clockwork Turret joins your deck. The smiths sell the Lord-Marshal the same guns: an extra gunner and an extra knight hold the Trenchworks.',
              pack: 'ferrin', lean: null, effect: 'pack:ferrin;card:tech_turret;flag:marshal_guns' },
            { label: 'Seal the Steward\'s charter', gain: 'Opens the Aurelan pack. The Steward\'s Charter joins your deck. A Ruadhan volunteer who trusted you walks back to the Redwold: you lose a random card.',
              pack: 'aurelan', lean: null, effect: 'pack:aurelan;card:aurelan_charter;lose:any' } ] },
      ],

      outro: [
        { art: ['adam', 'summoner'], kicker: 'Act 2', title: 'The candle burns low', body: [
          'Adam sits with you in the trench at night, his iron hand on his knee, his other hand near yours. Neither of you says the thing. You are old now. He never will be.',
          'Merrith is thinner in you than she was. In Aldrath, behind walls of pale stone, the head of the gods counts his candles, and sees that one burns low.' ] },
        { art: ['b_marshal', 'adam'], kicker: 'Act 2', title: 'The war dam', body: [
          'Up the valley, the lords\' engineers are measuring the river. A dam across the Rede, and below it a low field where the Ruadhan army camps every winter.',
          '"They mean to drown them," Adam says. "All of them, in one night." Merrith whispers something you cannot hear. It sounds like no.' ] } ] },
  ],

  packs: {
    wayfolk: { name: 'Wayfolk', people: 'Wayfolk', god: 'Hollin',
      blurb: 'People of Hollin the Wayfarer, god of the open road. Quick, many, and never far from help.',
      cards: [
        { id: 'wayfolk_skirmishers', name: 'Wayfolk Skirmishers', short: 'Skirmishers', type: 'Unit', need: 1, count: 3, art: 'knives',
          role: 'Fast, light skirmishers; harass the flanks and fall back to the main line when hurt',
          text: 'Drovers with slings and long knives. They strike the enemy\'s edges and never stand still.',
          move: 'Scatter: when caught, they break apart and regroup behind your line.' },
        { id: 'wayfolk_caravan', name: 'Caravan Guard', short: 'Caravan', type: 'Unit', need: 1, count: 2, art: 'caravan',
          role: 'Wall in front of the Summoner: Guard and Taunt',
          text: 'Wayfolk drivers with long poles. They form a wall in front of you and draw enemies onto it.' },
        { id: 'wayfolk_road_kin', name: 'Kin of the Road', short: 'Road Kin', type: 'Spell', need: 2,
          role: 'Reinforcement spell: one extra wave for the next unit card played',
          text: 'Word goes down the road. The next regiment you call brings a wave of Wayfolk kin behind it.' },
      ] },
    ferrin: { name: 'Ferrin', people: 'Ferrin', god: 'Ostrak',
      blurb: 'Ferrin smiths and gunners, Ostrak\'s people: powder, gears and iron.',
      cards: [
        { id: 'tech_gun_crew', name: 'Gun Crew', short: 'Guns', type: 'Unit', need: 1, count: 2, art: 'archer',
          role: 'Slow, long-range artillery; heavy hits on groups, weak up close',
          text: 'Two gunners and a long iron barrel. Slow to load, loud, and terrible on bunched enemies.',
          move: 'Grapeshot: blasts the closest group in a cone.' },
        { id: 'tech_barricade', name: 'Engineers\' Barricade', short: 'Barricade', type: 'Structure', need: 1,
          role: 'Blocking structure in a dedicated slot; soaks damage, never attacks',
          text: 'Timber, iron spikes and sandbags across midfield. Enemies must break it or go round.' },
        { id: 'tech_turret', name: 'Clockwork Turret', short: 'Turret', type: 'Structure', need: 2,
          role: 'Strong defensive structure; repeating shots at anything near the Summoner',
          text: 'A wound brass gun on a tripod. It fires at any enemy that comes close to you, until its spring runs down.' },
      ] },
    ruadhan: { name: 'Ruadhan', people: 'Ruadhan', god: 'Brannoch',
      blurb: 'Tall, red-haired hill folk of the Redwold, Brannoch the Bondkeeper\'s people. Riders, hounds, and the bond between beast and tamer.',
      cards: [
        { id: 'ruadhan_hounds', name: 'War Hounds', short: 'Hounds', type: 'Unit', need: 1, count: 4, art: 'hound',
          role: 'Fast flankers; run round the edges and pick off stragglers',
          text: 'Ruadhan war hounds. Fast, they run round the edges and tear at stragglers.' },
        { id: 'ruadhan_riders', name: 'Ruadhan Riders', short: 'Riders', type: 'Unit', need: 1, count: 2, art: 'rider',
          role: 'Mounted charge; swift breakers that hit the biggest enemy',
          text: 'Riders on shaggy hill ponies. They charge the biggest enemy.',
          move: 'Charge: the first blow after a run hits much harder.' },
        { id: 'ruadhan_tamer', name: 'Beast-Tamer', short: 'Tamer', type: 'Unit', need: 2, count: 1, art: 'tamer',
          role: 'Pack leader; beasts near her fight harder',
          text: 'She walks with your beasts, and they fight harder near her.' },
        { id: 'ruadhan_call', name: 'Brannoch\'s Call', short: 'Call', type: 'Spell', need: 2,
          role: 'Reinforcement spell: the next unit arrives at once with one more soldier',
          text: 'A horn on the hill. Your next unit card arrives at once, with one more soldier.' },
      ] },
    aurelan: { name: 'Aurelan', people: 'Aurelans', god: 'Maelis',
      blurb: 'Settler-knights from the eastern isles, Maelis the Steward\'s people. Steel, long pikes, and charters for everything.',
      cards: [
        { id: 'aurelan_knights', name: 'Aurelan Knights', short: 'Knights', type: 'Unit', need: 1, count: 2, art: 'knight',
          role: 'Armoured guards; slow, hard to kill, turn back to guard the Summoner',
          text: 'Armoured knights. Slow and hard to kill; they turn back to guard you.' },
        { id: 'aurelan_pikes', name: 'Aurelan Pikes', short: 'Pikes', type: 'Unit', need: 1, count: 4, art: 'pike',
          role: 'Long reach; hold the line and draw enemies onto it',
          text: 'Levies with long pikes. They hold the line and draw enemies onto it.' },
        { id: 'aurelan_banner', name: 'Field Banner', short: 'Banner', type: 'Structure', need: 1, art: 'banner_a',
          role: 'Support structure; allies near it slowly heal',
          text: 'A lord\'s banner behind your line. Allies near it slowly heal.' },
        { id: 'aurelan_charter', name: 'Steward\'s Charter', short: 'Charter', type: 'Spell', need: 2,
          role: 'Building spell: the next structure is built stronger',
          text: 'Sealed in Maelis\'s name. Your next structure is built half again as strong.' },
      ] },
    ilvari: { name: 'Ilvari', people: 'Ilvari', god: 'Seraveth',
      blurb: 'The outlawed magic of hedge-witches and wise women. It works. Every spell spent outside the law goes somewhere, and the gods\' claimed are listening.',
      cards: [
        { id: 'magic_hedge_charm', name: 'Hedge Charm', short: 'Charm', type: 'Spell', need: 1,
          role: 'Control spell; slows a group, small damage over time',
          text: 'Waits until enemies bunch up, then thorns and nettles bind their feet for a few seconds.' },
        { id: 'magic_hedge_witch', name: 'The Hedge-Witch', short: 'Witch', type: 'Unit', need: 1, count: 1, art: 'mercy',
          role: 'Ranged healer and support; fragile, stays at the back',
          text: 'The woman from Hangman\'s Rise, or one like her. She heals the most hurt soldier near her.',
          move: 'Old Words: a green burst that heals everyone near her once.' },
        { id: 'magic_wild_spirit', name: 'Wild Spirit', short: 'Spirit', type: 'Unit', need: 2, count: 1, art: 'banner',
          role: 'Strong spirit bruiser called with outlaw magic, not by Merrith; hits hard, fades after a while',
          text: 'A spirit called by hedge magic, not by Merrith. It fights fiercely, then fades, and leaves the air a little greyer.' },
      ] },
  },
};
if (typeof module !== 'undefined') module.exports = STORY;

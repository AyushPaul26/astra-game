(() => {
  const chapters = [
    ["Prologue", "Cut the Line", "a1", "opening"],
    ["Chapter I", "The Empty Pier", "b1", "arrival"],
    ["Chapter II", "Fire on the Water", "c3", "debt"],
    ["Chapter III", "What the Dead Ate", "d1", "market"],
    ["Chapter IV", "The Captain’s Ink", "e1", "reckoning"],
    ["Chapter V", "One Seat Left", "f1", "lowTide"],
    ["Chapter VI", "The Second Stroke", "g1", "dawn"]
  ];
  const nodes = {};
  const scene = (id, chapter, title, art, lines, next) =>
    nodes[id] = { type: 'scene', chapter, title, art, lines, next };
  const run = (id, chapter, stage, task, text, next, more = {}) =>
    nodes[id] = { type: 'run', chapter, stage, task, text, next, ...more };
  const choice = (id, chapter, title, intro, options) =>
    nodes[id] = { type: 'choice', chapter, title, intro, options };
  const narration = line => ["The Lantern Strait", line];

  scene('opening', 0, 'The last place', 'a1', [
    narration('Seven monsoons ago. The last ferry is packed with children. A watchtower is coming loose from the mud.'),
    ['Arun','I can make room for one. Give me your hand.'],
    ['Mira','Take his first. Nao, feet up. Like we practiced.'],
    ['Tomoe','Cut that rope! You have until the tower comes down.','a2'],
    ['Mira','I know the high steps. I’ll get the others through the customs gate.']
  ],'moor');
  run('moor',0,'storm','rope','Reach the mooring and cut the line.','cut');
  scene('cut',0,'Too far to jump','a3',[
    ['Arun','I’ll come back round. Wait where I can see you.'],
    narration('Mira knocks twice on the post. Their signal from childhood. Arun scrapes his blade along the rail.'),
    ['Mira','I heard you.','a4'],
    ['Nao','Where’s your sister going?'],
    narration('The tower falls between them. The ferry clears the pier.')
  ],'arrival');
  scene('arrival',1,'A boat called Hurry','b1',[
    narration('Seven years later. The Lantern Strait opens its festival to the public for the first time since the salt war.'),
    ['Nao','I built a racer. I call her Hurry. Get in.'],
    ['Arun','Where do I put my other leg?'],
    ['Nao','You can bring one leg or one sword.'],
    ['Tomoe','We remember those who stood watch, and those who never came home.','b3'],
    ['Arun','Captain. The lower pier. You skipped everyone on it.'],
    ['Tomoe','There’s no entry for the pier, Arun.']
  ],'lamp');
  run('lamp',1,'gate','markers','Carry Mira’s lamp to the shrine.','bellRings',{markers:['Light Mira’s lamp']});
  scene('bellRings',1,'The first stroke','b4',[
    ['Nao','Who’s it for?'],
    ['Arun','Mira. She always made me light hers. Said I owed her for losing at dice.'],
    narration('The bell invites the dead to visit until dawn. This year, forty-three shadows tear loose from the living.','b5'),
    ['Nao','Mine just climbed a wall. Can a shadow do that?','b5'],
    ['Arun','Get the children behind the gate. Don’t follow it.','b6']
  ],'gateFight');
  run('gateFight',1,'gateNight','fight','Drive the drowned armor away from the gate.','twoKnocks',{
    waves:[['shade','shade','runner'],['runner','shade','archer']]
  });
  scene('twoKnocks',1,'Two knocks','b7',[
    narration('The last suit leaps for the gate beam. Arun’s arrow pins a sleeve to the red post.'),
    ['Nao','Why’d you shoot the sleeve?'],
    ['Mira','Seven years, and you still aim for the expensive sleeve.','b8'],
    ['Arun','I kept looking. They said you’d gone across.'],
    ['Mira','Arun, look at the water.']
  ],'debt');

  scene('debt',2,'Forty-three shadows','c1',[
    narration('Arun’s hand passes through Mira. She takes his brush and writes 43 on his palm.'),
    ['Mira','The missing have to hear a living person answer their names. Watch.'],
    ['Kurogane','Emi. Of the kitchen window.','c2'],
    narration('A girl in the bow raises a hand. The clerk looks in the harbor roll and shakes his head.'),
    ['Kurogane','Every year you turn the page. At dawn I’ll take the owners of these shadows unless you bring me their names and a vow that will outlast you.'],
    ['Nao','Forget the ropes. I can get Hurry under that boom.','c3']
  ],'burningPier');
  run('burningPier',2,'fire','runfire','Cross the burning dock and loose the rigging.','harborTurn',
    {markers:['Loose the first pulley','Cut the burning mast'],waves:[['runner','archer','shade']]});
  choice('harborTurn',2,'One turn','The mast falls across the channel. Nao can reach the trapped crews or the signal tower before the current turns.',
    [
      { label:'Free the crews', hint:'Bring the crews of both shores to the shrine. The beacon will go dark.', next:'rescueCrews', flag:['crews',true] },
      { label:'Save the signal tower', hint:'Light a path for the fishing boats. The crews will have to row out to sea.', next:'rescueTower', flag:['crews',false] }
    ]);
  run('rescueCrews',2,'fire','rescue','Cut the burning net to free both crews.','crewsSafe',
    {markers:['Free Tamarind Quay’s crew','Free Reed Island’s crew'],waves:[['shade','runner']]});
  run('rescueTower',2,'fire','tower','Shoot the water tanks above the signal tower.','towerSafe');
  scene('crewsSafe',2,'Follow the surf','c6',[
    ['Deckhand','You’ll want that red rope back. Where do we meet?'],
    ['Arun','Bring both crews to the shrine. We’ll need you at first light.'],
    ['Nao','Beacon’s gone. I can hear surf on the reef. Follow my voice in.'],
  ],'blackWater');
  scene('towerSafe',2,'Light on the reef','c7',[
    ['Nao','I can see both crews. They’re alive. The tide won’t let them back before dawn.'],
    ['Arun','Then we’ll find another way. Lead the fishing boats in by the beacon.']
  ],'blackWater');
  scene('blackWater',2,'Under the lunch money','c8',[
    ['Arun','Where are the names?'],
    ['Mira','Under the lunch money. I used to work the till down here.'],
    ['Mira','Wait at the old hatch. You’ll know when I get there.']
  ],'market');

  scene('market',3,'The finest carp','d1',[
    narration('On the other side of the surface, the flooded market is still open. Fish swim above the shutters.'),
    ['Fishmonger','Eight coppers. See the size of him?'],
    ['Mira','Yesterday it was four.'],
    ['Fishmonger','Then come back later.'],
    ['Cricket','Did they print my name yet? I can’t hear it when I say it myself.','d2'],
    ['Mira','Tell me about your lunch. I’ll write the rest.']
  ],'paperGuard');
  run('paperGuard',3,'market','smoke','Pass the kitchen shutters and disperse the paper guards.','hatch',
    { hero:'Mira', waves:[['paper','paper','paper'],['paper','archer']] });
  scene('hatch',3,'Two sets of books','d5',[
    ['Nao','How do you know where to push?'],
    ['Arun','She knocks twice. I answer. If she knocks again, I’m in the wrong place.'],
    narration('Two knocks rise through the boards. Arun scrapes his blade along the hatch. Nao puts his shoulder to it.'),
    narration('Arun and Nao roll the millstone off the hatch. Light falls across the dial. Mira opens the safe. A ledger lies under a stack of copper tokens.'),
    ['Mira','The cook kept a tab for every bowl. Even if you couldn’t pay.','d6']
  ],'tokens');
  run('tokens',3,'market','tokens','Trace the three meals by the lanterns.','cricketToken',
    {hero:'Mira',markers:['Mango token','Pickle jar token','Window seat token']});
  const quizzes = [
    ['cricketToken','A mango stone','Cricket traded half his rice for a mango. There’s a yellow thumbprint on token 07.','Kavi','Fumi','Emi','fumiToken'],
    ['fumiToken','An empty pickle jar','Auntie Pickle brought her own jar. Token 19 still smells of mustard oil.','Fumi','Emi','Kavi','emiToken'],
    ['emiToken','The window seat','The girl with the shell clip waited by the window for her aunt. She left token 36 on the sill.','Emi','Kavi','Fumi','seal']
  ];
  quizzes.forEach(([id,title,clue,answer,a,b,next],i) => {
    const names = i === 1 ? [a,answer,b] : i === 2 ? [a,b,answer] : [answer,a,b];
    nodes[id] = {type:'quiz', chapter:3, title, intro:clue, names, answer, next};
  });
  scene('seal',3,'The forty-third token','d7',[
    ['Mira','Kavi. Fumi. Emi. There you are. Check it, all of you.'],
    ['Emi','Can Auntie hear it too?'],
    narration('Mira writes forty-two names. She turns the token at her neck face down and tucks it under her drape. Two damp pages peel apart.'),
    ['Mira','Tomoe’s seal on the official roll. “Lower pier certified empty.”','d8'],
    ['Mira','And the same seal on the kitchen bill. Forty-three unpaid meals, sealed two hours earlier.'],
    ['Mira','She knew we were there.']
  ],'reckoning');

  scene('reckoning',4,'The captain’s ink','e1',[
    narration('Midnight. Tomoe feeds dispatches to the brazier. Arun sets the wet kitchen ledger on her desk. Steam lifts from its binding.'),
    ['Arun','Forty-three bowls. Your seal. The same ink as the report that said the pier was empty.'],
    ['Tomoe','That grease stain. The cook wanted a new book. I used to eat there every morning.'],
    ['Tomoe','I let those families in. The truce barred them from the quay. I thought I could feed them and get them home before anyone had to know.','e2'],
    ['The Lantern Strait','Seven years earlier. After the ferry leaves, Mira leads the families up to the customs gate. The chain holds. Tomoe hears them through the wood.','e3'],
    ['Mira','We’ve got children on the steps. Tell her we’ve got children.'],
    ['Arun','Where was the key?'],
    ['Tomoe','In my pocket. I sent a boy to look at my house. I thought I had another minute to decide.'],
    ['Arun','I know what a minute costs. Give me the seal.','e4'],
    narration('The hook of her naginata pins the book to the desk. Arun watches her elbow, the way she taught him.')
  ],'duel');
  run('duel',4,'hall','fight','Disarm Tomoe. Cut her exposed armor cords.','keyConfession',{waves:[['tomoe']]});
  scene('keyConfession',4,'What she can give','e5',[
    narration('The naginata lies between them. Tomoe opens her fist. A red impression of the key crosses her palm. Arun steps back and waits.'),
    ['Tomoe','I signed the report so they wouldn’t know I let the families in. It let me keep the uniform.'],
    ['Arun','You can put your name on a paper, or say this where the families can hear you.']
  ],'testimony');
  choice('testimony',4,'Say it where they can hear','What will Arun ask Tomoe to give up tonight?',[
    {label:'Demand public testimony',hint:'Hold the stairs against her guards. Tomoe can lift the ban at the bell.',next:'escort',flag:['testimony',true]},
    {label:'Take the signed confession',hint:'The guards let you pass. The papers force a hearing, but the ban stands at dawn.',next:'signed',flag:['testimony',false]}
  ]);
  run('escort',4,'hall','fight','Hold the stairs until Tomoe reaches the landing.','escortDone',
    {kit:'naginata',waves:[['ward','ward','archer']]});
  const descent=[
    ['The Lantern Strait','Down on the tidal steps, Mira counts her passengers into groups. Arun holds up the book.','e8'],
    ['Arun','You’ve got forty-two names.'],
    ['Mira','I know.']
  ];
  scene('escortDone',4,'I’ll be at the bell','e6',[
    narration('At the upper landing Tomoe returns the kitchen ledger. The seal and the key are tucked inside.'),
    ['Tomoe','I’ll be at the bell. They’ll hear me lift the order myself.'],
    ['Arun','Tell them who had the key.'],
    ['Tomoe','I will.'],
    ...descent
  ],'lowTide');
  scene('signed',4,'What a signature buys','e7',[
    narration('Tomoe signs her confession. She lays it beside the gate order, the seal and the key.'),
    ['Tomoe','Take these to the council when the sun comes up. They’ll have to open a hearing.'],
    ['Arun','Come to the bell yourself.'],
    ['Tomoe','I’ll answer at the hearing. Take the naginata too.'],
    narration('Arun gathers the papers and lifts her weapon. The guards stand aside. Tomoe stays at the desk.'),
    ...descent
  ],'lowTide');

  scene('lowTide',5,'One empty line','f1',[
    narration('The tide goes out. Arun descends toward the ferry with the corrected roll and Tomoe’s seal.'),
    ['Kurogane','She’s counted them at every crossing. Tonight you get to hear their names.'],
    ['Arun','Forty-two found. Forty-three places. I know whose is missing.']
  ],'tidalSteps');
  run('tidalSteps',5,'river','markers','Follow Mira down the tidal steps.','exchange',
    {kit:'naginata',markers:['Set down a lamp for Kavi','Join Mira at the ferry']});
  scene('exchange',5,'Put my name down','f2',[
    ['Arun','I’ve stamped it with Tomoe’s seal. That’s my name on the last line. You can put me in her place. I can stay.'],
    ['Mira','I want another morning. I want hot rice. I want to grow old enough to make fun of your knees.','f3'],
    ['Mira','You don’t get to turn that into permission to die.'],
    ['Arun','Tell me what happened after the boat went.'],
    ['Mira','We sat on the last step. Cricket was frightened, so I taught him our knock. Something beneath the water answered.','f4'],
    ['Mira','[Two knocks] I left myself off until I was ready to hear you say my name.','f5'],
    ['Arun','Want me to write it now?'],
    ['Mira','Yes. Put it where they can all see.']
  ],'astra');
  run('astra',5,'river','markers','Restore Mira’s name and collect the Astra.','oneMinute',
    {kit:'naginata',markers:['Write Mira on the roll','Take the Astra from Nao']});
  scene('oneMinute',5,'The boy on the boat','f6',[
    ['Nao','One bronze arrow inside the split striker. The letters call it the Astra. One shot to carry a vow.'],
    ['Mira','One keeper may swear the vow, or both crews may swear it together. If we break the bell, the dead can all go on. They can never visit again.'],
    ['Kurogane','You’re the boy she lifted onto the ferry. She gave you her place.','f7'],
    ['Nao','I remember her scarf in my fist. She told me to let go.'],
    ['Kurogane','I waited under those steps for seven years. If you have a vow, say it at the bell. Before the sun gets there.','f8'],
    ['Mira','Arun. Take the uphill steps. I’ll bring them to the landing.']
  ],'dawn');

  scene('dawn',6,'The tide in the stone','g1',[
    narration('Kurogane drags his club across the stone. Black water fills the grooves and empty armor climbs out.'),
    ['Nao','I can’t climb and hold the roll shut!','g2'],
    ['Arun','Tie it with your red rope. Stay where I can see you. Save the bronze arrow for the vow.']
  ],'stairs');
  run('stairs',6,'bell','fight','Clear the stairs and open a path for Nao.','ironTalk',
    {kit:'naginata',waves:[['paper','ward','runner'],['archer','shade','ward']]});
  scene('ironTalk',6,'Three iron clasps','g3',[
    ['Mira','The shadows are tied to the ferry. Follow the lines back to the iron!'],
    ['Arun','I see three clasps. Keep them clear of the edge.','g4'],
    ['Nao','The ferry draws close after he strikes. That’s your shot.']
  ],'oniFight');
  run('oniFight',6,'bell','oni','Survive Kurogane’s strikes and shoot the three iron clasps.','names',
    {kit:'naginata'});
  scene('names',6,'Someone answers','g5',[
    ['Nao','The shadows are loose. Why are they still pulling?'],
    ['Mira','The crossing hasn’t closed. Kavi, keep close to Fumi. Emi, take my hand.']
  ],'flame');
  run('flame',6,'bell','flame','Carry Mira’s lamp to all three voices.','lowerBow',
    {hero:'Mira',markers:['Call Kavi','Call Fumi','Call Emi']});
  scene('lowerBow',6,'The final minute','g6',[
    ['Emi','Emi. Of the window seat by the kitchen.'],
    ['Emi’s aunt','I hear you, Emi. I kept your shell. It’s here.'],
    narration('[Two knocks, then a scrape] Mira taps the bronze. Arun answers with the arrowhead and slowly lowers the bow.'),
    ['Mira','Arun. Do you hear me?','g7'],
    ['Arun','Of course.'],
    ['Kurogane','When the two of you are gone, who will know that boy liked mangoes?','g8'],
    ['Mira','Ask the people who came. Then let them answer.'],
    ['Kurogane','One minute. I can keep the sun off the bell that long.']
  ],'lastChoice');
  choice('lastChoice',6,'Who will answer?','Kurogane lays down his club. His shadow buys them one final minute.',
    [
      {label:'Share the vow',hint:'Both crews answer after Tomoe revokes the old order.',next:'shared', requires: ['crews','testimony']},
      {label:'Become keeper',hint:'Arun keeps the annual crossing. His vow binds him to Reed Island for life.',next:'keeper'},
      {label:'Break the bell',hint:'Free the living and send the dead onward. The festival visits end.',next:'silence'}
    ]);
  scene('shared',6,'If one shore forgets','a5',[
    ['Tomoe','I had the key. I heard them. I kept it in my pocket. The ban is over.'],
    ['Deckhand','Is this going to mean we all work on festival night?'],
    ['Nao','It had better. Take the rope.'],
    ['Both crews','If one shore forgets, the other will answer.','a6'],
    narration('Arun fires through the restored roll. Nao mends the striker with the red rope. At Mira’s name the bell sounds, and the forty-three go home.'),
    ['Arun','Mira. You still owe the kitchen for one bowl of rice.','a7'],
    ['Mira','Put it on my brother’s account.'],
    ['Mira','My place is on the ferry. I’m ready.'],
    narration('The council removes Tomoe from command. One year later, all forty-three names are carved in the steps. Arun leaves a bowl beside him on Nao’s boat.'),
    ['Arun','[Two knocks on the bench] Are you there? [A spoon scrapes the bowl]','a8'],
    ['Mira','You put the ginger in the wrong bowl again.']
  ],'endShared');
  scene('keeper',6,'The house beside the bell','h1',[
    ['Arun','For as long as I draw breath, I will be here to answer.'],
    narration('The Astra pins the roll to the bronze. Arun tries to step towards the skiff. The new bronze line pulls him back.','h2'),
    ['Arun','Bring the striker. We still owe them a crossing.'],
    narration('The second stroke returns the shadows home. For the length of it, he feels Mira’s hands on his cheeks.','h3'),
    ['Mira','You’ll have to learn to cook rice.'],
    ['Arun','Come back next year and tell me how I did.'],
    ['Mira','I’ll take this crossing. Save me a bowl.'],
    narration('The roll goes public. Tomoe loses her command. Many years later, Arun dies in the keeper’s house. Nao adds his name and reads it freely.','h4'),
    ['Mira','I’ve been on this ferry longer. Give me that.'],
    ['Arun','You’ve had practice. Let me try.']
  ],'endKeeper');
  scene('silence',6,'The morning without bells','h5',[
    ['Mira','There’s still time to say goodbye. Will you stand with me while I say it?'],
    ['Arun','I’ll stand right here.'],
    narration('Arun leaves the Astra unused. He and Kurogane lift the club. The bell splits. All forty-three shadows return.','h6'),
    ['Kurogane','I’ll put the ferry in your hands. You know everyone aboard.'],
    ['Mira','You can sit with them this time.','h7'],
    ['Mira','I’ll take the oar. Everyone aboard.'],
    narration('Arun knocks twice on the broken bronze. An answering scrape crosses the water.'),
    narration('Tomoe loses her command. The roll goes public. Years later, Nao makes hinges of the bronze. The gate opens from both sides. Arun offers a child a bowl.','h8'),
    ['Child','Who was it for?'],
    ['Arun','My sister. She’d want you to eat it while it’s hot.']
  ],'endSilence');
  for (const [id,name,text,art] of [
    ['endShared','Shared','The crossing now belongs to both shores.','a8'],
    ['endKeeper','Keeper','Arun kept the bell until he could board the ferry himself.','h4'],
    ['endSilence','Silence','The living kept the names. The gate stayed open.','h8']
  ]) nodes[id] = {type:'end',chapter:6,title:name,text,art};

  // A chapter starts before its own choice. An unanswered choice is distinct
  // from a deliberate false (tower or signed confession).
  function entryFlags(index,choices={}){
    const flags={};
    if(!chapters[index])return flags;
    for(const [key,chapter] of [['crews',2],['testimony',4]]){
      if(index>chapter&&choices&&Object.hasOwn(choices,key)&&typeof choices[key]==='boolean')
        flags[key]=choices[key];
    }
    return flags;
  }
  function available(option,choices={}){
    return !!option&&(!option.requires||option.requires.every(key=>
      !!choices&&Object.hasOwn(choices,key)&&choices[key]===true));
  }
  // Old saves used three fixed quiz stops. Once a desk state exists its bits,
  // in Kavi, Fumi, Emi order, describe progress independently of the open quiz.
  const marketStops=['market','paperGuard','hatch','tokens','cricketToken','fumiToken','emiToken','seal'];
  const smallInt=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max?n:0;
  function marketState(id,raw){
    const step=marketStops.indexOf(id);
    if(step<0)return null;
    const sealed=id==='seal';
    const passed=step>=2||raw?.passed===true;
    const opened=step>=3||passed&&raw?.opened===true;
    const heard=sealed||raw==null&&step>=4?7:smallInt(raw?.heard,7);
    const oldMatches=id==='fumiToken'?1:id==='emiToken'?3:0;
    const matched=sealed?7:raw==null?oldMatches:opened?smallInt(raw.matched,7)&heard:0;
    const placed=opened?(smallInt(raw?.placed,7)&heard)|matched:0;
    const hints=[0,1,2].map(i=>smallInt(raw?.hints?.[i],3));
    const state={heard,placed,matched,hints,carp:smallInt(raw?.carp,4),opened,passed};
    if(Number.isFinite(raw?.x)&&Math.abs(raw.x)<=25&&Number.isFinite(raw.z)&&Math.abs(raw.z)<=25){
      state.x=raw.x;state.z=raw.z;
    }
    if(Number.isFinite(raw?.yaw)&&Math.abs(raw.yaw)<=1e6)state.yaw=raw.yaw;
    return state;
  }
  // Derive equipment and recovered evidence from the current story boundary.
  // Evidence is a party milestone, even when another character carries it.
  const ids=new Map(Object.entries(nodes).map(([key,node])=>[node,key]));
  function inventory(id,choices={}){
    const node=typeof id==='object'?id:Object.hasOwn(nodes,id)?nodes[id]:null;
    if(!node)return null;
    const key=ids.get(node);
    const hero=node.hero||(node.chapter===3?'Mira':'Arun');
    const seal=node.chapter>=5||key==='signed'||key==='escortDone';
    const kit=node.kit||(hero==='Mira'?'ring':seal?'naginata':'sword');
    // The book accounts for 43 meals, including the token still on Mira's neck.
    const ledger=node.chapter>=4||node.chapter===3&&!['market','paperGuard','hatch'].includes(key);
    // Derive the handover from the checkpoint. Continue and Skip both get one
    // set of documents, even on old saves that predate the inventory labels.
    const confession=key==='signed'||node.chapter>=5&&choices?.testimony===false;
    return {hero,kit,bow:hero==='Arun',astra:node.chapter===6||key==='oneMinute',
      ledger,tokens:ledger?43:0,roll:node.chapter>=5,seal,confession,
      ...(seal?{gateKey:true,gateOrder:confession}:{}),
      ...(node.chapter===6||key==='oneMinute'?{oathArrow:['endShared','endKeeper'].includes(key)?'spent':
        key==='endSilence'?'unused':'reserved'}:{})};
  }
  window.AstraStory = { chapters, nodes, entryFlags, available, inventory, marketState };
})();

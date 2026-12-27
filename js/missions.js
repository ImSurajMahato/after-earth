/* AFTER EARTH story: 8 missions, cinematic dialogues */
export const STORY=[
  { id:0, type:'goto', title:'SIGNAL IN THE DUST',
    objective:'Reach Relay Beacon 1 in the central plaza',
    target:{x:0,z:-120,r:9},
    lines:[
      {who:'CMDR VEGA',text:'Recon team, do you copy? Your drop pod landed two klicks south of Colony Kepler-9.'},
      {who:'CMDR VEGA',text:'Forty-seven days of silence. No distress call, no power readings. Nothing.'},
      {who:'OM-8',text:'Correction, Commander: one signal. Very faint. Very weird. I like it already.'},
      {who:'CMDR VEGA',text:'Get to Relay Beacon 1 in the central plaza and boost the relay. We need eyes on this colony.'},
      {who:'OM-8',text:'Stay close to me, chief. The dust out here eats oxygen for breakfast.'}
    ],
    debrief:[
      {who:'OM-8',text:'Relay boosted! And look at this place... whole city just... stopped. Doors open, food on tables.'},
      {who:'CMDR VEGA',text:'No bodies. No signs of a fight. Whatever happened, it was fast.'}
    ]},
  { id:1, type:'collect', title:'SHARD HUNT',
    objective:'Recover 3 signal shards around the colony',
    target:null,
    lines:[
      {who:'CMDR VEGA',text:'The relay caught something strange: hard-light signal shards, scattered across the district.'},
      {who:'OM-8',text:'They hum when I scan them. Not human tech, chief. Not colony tech either.'},
      {who:'CMDR VEGA',text:'Recover all three. Whatever brought this colony down left fingerprints on them.'}
    ],
    pickupLines:[
      {who:'OM-8',text:'Shard one secure! It is vibrating like a tiny angry bee.'},
      {who:'OM-8',text:'Shard two! Careful, it is warm. Things out here should NOT be warm.'},
      {who:'OM-8',text:'Last shard in the bag. I can feel the pattern forming...'}
    ],
    debrief:[
      {who:'CMDR VEGA',text:'Good work. The shards align into a map... pointing at the habitat domes.'},
      {who:'OM-8',text:'Someone drew us a treasure map, chief. I vote we follow it.'}
    ]},
  { id:2, type:'talk', title:'VOICES BELOW',
    objective:'Find the survivor at the west habitat dome',
    target:{x:-90,z:28,r:6},
    lines:[
      {who:'CMDR VEGA',text:'Wait... the shard map is pulsing. Team, there is a living heat signature inside the west dome.'},
      {who:'OM-8',text:'A survivor! Forty-seven days alone in the dark. Talk about a bad roommate situation.'},
      {who:'CMDR VEGA',text:'Approach carefully. If the colony went dark in seconds, whoever is still breathing knows why.'}
    ],
    debrief:[
      {who:'DR. LIN',text:'You... you are real. I watched seventy people walk into the light and never come back.'},
      {who:'DR. LIN',text:'The Shades came with the signal. Day and night, they take anyone who steps outside my dome.'},
      {who:'DR. LIN',text:'The main generator is still down. Restore it, and I can reboot the colony grid from here.'},
      {who:'DR. LIN',text:'Take my access key. And soldier... do not let them circle you.'}
    ]},
  { id:3, type:'defend', title:'BLACKOUT PROTOCOL',
    objective:'Restore the east generator and hold your ground',
    target:{x:82,z:-150,r:5},
    lines:[
      {who:'DR. LIN',text:'That is the main generator. It has been dead for weeks... wake it up.'},
      {who:'CMDR VEGA',text:'Powering it up will light this whole district like a beacon. And the Shades hunt light.'},
      {who:'OM-8',text:'So the plan is: turn on the biggest lamp on the planet, then survive. I LOVE this plan.'}
    ],
    debrief:[
      {who:'DR. LIN',text:'Grid is up! I am seeing activity under the relay tower... something is transmitting from below.'},
      {who:'CMDR VEGA',text:'That is our signal source. Get to the tower. End this.'}
    ]},
  { id:4, type:'hunt', title:'STREET SWEEP',
    objective:'Eliminate the Ravager patrols (0/8)',
    target:null,
    lines:[
      {who:'CMDR VEGA',text:'The signal woke something up, team. Ravager machines are patrolling the streets out there.'},
      {who:'DR. LIN',text:'They were colony security. Someone rewrote their orders: shoot anyone still breathing.'},
      {who:'OM-8',text:'So it is a straight street war now. Eight confirmed patrols. Clear them out, chief.'},
      {who:'CMDR VEGA',text:'Watch the red optics. They hunt in packs. Use the buildings, pick them off one by one.'}
    ],
    pickupLines:[],
    debrief:[
      {who:'OM-8',text:'Streets are quiet again. Eight wrecks, zero scratches on my favorite humans.'},
      {who:'CMDR VEGA',text:'Their wrecked cores kept broadcasting one word on loop: TOWER. That is where it ends.'}
    ]},
  { id:5, type:'upload', title:'THE TOWER',
    objective:'Upload the counter-signal at the relay tower base',
    target:{x:0,z:-197,r:6},
    lines:[
      {who:'CMDR VEGA',text:'Base of the relay tower. Upload the counter-signal Dr. Lin wrote into the shards.'},
      {who:'OM-8',text:'Heads up, chief! The dust is moving wrong. They know we are here.'},
      {who:'CMDR VEGA',text:'Hold that position until the upload completes. Whatever comes... hold.'}
    ],
    debrief:[
      {who:'DR. LIN',text:'Counter-signal is live. The light... everyone the light took, they are walking OUT of it.'},
      {who:'CMDR VEGA',text:'Kepler-9 is answering. Forty-seven days of silence... broken. One beacon left.'}
    ]},
  { id:6, type:'final', title:'HOMECOMING',
    objective:'Reach the final beacon south of the colony',
    target:{x:0,z:-285,r:9},
    lines:[
      {who:'CMDR VEGA',text:'One more beacon between you and the extraction ship. Move, team.'},
      {who:'OM-8',text:'Forty-seven days of dark, and today the whole sky is turning on. Walk tall, chief.'}
    ],
    debrief:[
      {who:'DR. LIN',text:'Grid stable. People breathing. And I found the old evacuation manifest... the south-east pad is still spaceworthy.'},
      {who:'CMDR VEGA',text:'Then we finish this. Get to the pad and call the ship home.'}
    ]},
  { id:7, type:'extr', title:'THE EXTRACTION',
    objective:'Reach the evacuation pad and call the ship',
    target:{x:60,z:-240,r:8},
    lines:[
      {who:'CMDR VEGA',text:'The pad is lit, team. The ship answers the counter-signal. Everyone is waiting to go home.'},
      {who:'OM-8',text:'Last walk, chief. Make it a good one.'}
    ],
    debrief:[
      {who:'DR. LIN',text:'Ship is down. Doors open. Seventy-one souls boarding, and every one of them because of you two.'},
      {who:'CMDR VEGA',text:'Colony Kepler-9: restored. Recon team: legendary. Mission complete.'},
      {who:'OM-8',text:'Best. Campaign. EVER.'}
    ]}
];

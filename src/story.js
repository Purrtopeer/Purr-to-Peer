// (v51) The story, told by Purr, the Mesh, the King's children, the King and Queen, the neighbors and the prisoners: the owner writes
// every line (the codes are the text list's J, G, X, R and D sections and the comic book's). A line left empty is skipped, so
// the game runs the same without it. (v60: his whole script of 25 December. One line of text each: the code, a space, the words; ¶: a new line in the box. The words are those of textlist/noted.py.)
export const LINES = {};
const add = (t) => t.trim().split('\n').forEach((l) => { const i = l.indexOf(' '); LINES[l.slice(0, i)] = l.slice(i + 1).replace('¶', '\n'); });
// child 1
add(`
G-01 Bratla
G-02 This street is ours now, you human pleaser. Kneel, or I flatten you!
G-03 Cats don't kneel. Nice headset, though. Who'd you steal it from?
G-04 From someone who talked back. Get him, boys!
G-05 I'll give you one more chance, silly cat. Give up now and you will live!
G-06 Geeet him, you lousy fools! I have to report this and get backup!
G-07 When my headset goes quiet, Father will know, you filthy cat. They will own you!
G-08 Can't wait to meet them…
`);
// child 2
add(`
G-09 Arata
G-10 So you're the stray who made Bratla squeal. Hold still, I'll do it slowly.
G-11 Yeah, yeah, come get these paws, stinky vermin!
G-12 Vermin? I'll wear your whiskers in my tiara. Get him!
G-13 Back again, stray. Tonight I'm taking those paws.
G-14 Ouuuch, you're gonna regret that! Cover me, heeelp!
G-15 Youuu… crushed… meee… You're gonna be slain for this!
G-16 Slain? Nah. Crushed, though? That was you, and I've got plenty more of it for the rest!
`);
// child 3
add(`
G-17 Hratu
G-18 Ka-BOOM! That's me knocking. You're going to regret not listening to my siblings!
G-19 I doubt that. You're just a loud, stinky bunch, being a menace to society.
G-57 …And for my chips too.
G-20 Loud? You haven't heard loud yet. Light 'em up!
G-21 You got lucky last night, cat. Tonight I brought twice the powder.
G-22 Aargh! Keep him busy, rats! I need more powder!
G-23 You may beat me, cat, but my family will blow you to bits!
G-24 Don't worry, Sparky. I'll tell your family you went out with a big KaBoom.
`);
// child 4
add(`
G-25 Greata
G-26 Four nights of your blinking boxes, cat. Tonight I put them all to sleep.
G-27 Funny, your siblings said that too. Ask them how it went.
G-28 They were loud. I'm not. You won't even hear me coming.
G-29 You fixed them, cat? Cute. I'll shut them down again before dawn.
G-30 That hurt. Now I stop being quiet. SKREEEE!
G-31 Go ahead. The King and Queen will tear you apart, and the silence comes anyway.
G-32 It's peer to peer, stinky. You can't shut it down.
`);
// child 5
add(`
G-33 Drat
G-34 You killed my brothers and sisters, cat! You'll pay for every one of them!
G-35 Put it on my tab, kid.
G-36 Laugh now, cat! This town goes silent first, then the world. Rats will reign!
G-37 Arrgh! Now you'll pay double, cat!
G-38 The rats will avenge me and will reign, and one of us will wear the crown!
G-39 No, you won't!
`);
// the King
add(`
G-40 So you're the stray turning my street back on. Abratul turns you off.
G-41 Love the bottle-cap medal. Win it at the dump?
G-42 Joke all you like. The last cat who laughed at me is still in my cells.
G-43 Swarm him! When I come back up, this street goes silent forever!
G-58 Not while I'm here!
G-44 Hear that clang? Every gate is shut, and down here no one hears you.
G-59 You hear me, but you're going to wish you didn't.
G-45 NRATA! I'll take all nine of your lives for her!
G-60 I'm right here, come and get it!
G-46 They'll make another king, cat. There are always more of us.
G-47 Then they'd better make them smarter and not stinky.
`);
// the Queen
add(`
G-48 You murdered my children, cat. I'll melt the fur off your bones.
G-49 Careful, Your Highness. I just finished grooming.
G-50 Then stand still. Acid works best on clean fur.
G-51 Hold him, children! When Mother returns, she won't come alone.
G-52 Every rat in this nest is my child, cat. And they're all awake.
G-53 ABRATUL! For him, I'll melt this whole town into the sewers!
G-54 This was one nest, cat. My sisters have hundreds more.
G-55 Do they all smell like you, or did you get the special edition?
G-56 No answer? Typical royalty. Never around when you need them.
`);
// the opening, in the van
add(`
J-23 Remind me why I'm doing this. I could've taken that portal too. I'd be napping somewhere cozy now…
J-24 You feel for the ones left behind, you like hunting, and that new world looked boring to you.
J-25 Boring is good for naps… What about the dogs and the owls? They could have done it too.
J-26 Yea, you also said a cat doesn't run from rats. Plus, there's not a lot of yous to fight all the vermin.
J-27 Soo… five days in Cheddarford, huh? Then reinforcements come and pull these people out, or whatever.
J-28 Yup, five days. There will be snacks, if they have any food left. Maybe even Christmas presents.
J-29 Riiight…
J-30 The owls say hello. They finished clearing Oak City and say thanks for the help.
J-134 Youuu mutes, about time… What took you so long?
J-135 Not sure. They didn't sound too happy, it was a job for the dogs after all. Comms went down right after. I'm worried, Purr.
J-136 Yea, well… now it's done, aand they're owls, they're fine. Keep checking on different networks, I want to know when they arrive.
J-03 Meow wow, I already smell those stinky rodents…
`);
// day 1 begins; a neighbor calls out
add(`
D-05 Day 1. Time for work, Purr! Repair the nodes, install nodes on more houses and exterminate the vermin!
R-02 Is that all they sent us? A cat? ONE?!?! Dear God, we're doomed… Please, cat, call for reinforcements! The rats destroyed our lives…
J-04 Ma'am, I chose to come here, no worries now. Meowin' in the hood, gonna protect all the food! And eat some… if you're not stingy.
`);
// Bom Tuinn (#8 Maple Street): his node is fixed; his three weapons ({w}: the weapon's name), the second kind of upgrade
add(`
R-19 Hey there, mighty cat! Make sure to keep my node working. I'm developing some new weapons for the OSF, and you sure need them against these no-good creatures.
J-137 Oh wow, so that is why you guys stayed. Good to see humans still kept some fire in them!
R-44 Yes, buddy, the whole hood works for the resistance. Most build a new portal and teach their kids as much as they can about everything. We're preparing for the worst. Days have been really tough since Hinoki-to collapsed.
J-138 Hang in there, good people, we're going to make it right. The cat is here, and I just heard that the owls cleared Oak City, so we're making good progress. Stop with the negativity.
R-45 Glad to hear. I have to get back to work, I will let you know when I have something ready.
J-120 Awesome stuff!
R-28 Let me know what you want improved or tuned differently.
R-20 This {w} ain't much now, but I have some upgrades for it soon. You can take it from the porch. Don't let the rats get it first.
J-139 Funny Names Incorporated, huh? Used to chase one of those as a baby cat, training to catch mice and rats and birds… Now I get to use one to vaporize them…
J-121 Hairballs? I make my own for free. And what's with the funny names? I am helping here…
R-46 Thought you'd laugh at it.
J-140 Riight… Whatever, bud, I hope it works.
R-29 It will, those projectiles are burning hot!
J-141 Of course. Hot cat, hot weapon, everything fitting the story, I get it. Thanks, Bom!
R-47 Got a new one, Purr! You're going to love the name of this one, tried to keep the themed names.
J-142 Yea, whatcha got now? The Belly Rub Trap? The Vet Visit?
J-143 Maybe Cardboard Box Tank, or Pet Carrier of Doom?
J-144 What's this now? Make-Fun-of-the-Cat Day? You ungrateful lazybones.
J-145 Was trying to help you…
R-48 Got a better one: Fishbone Scatter.
J-146 Wow, it really is Make-Fun-of-a-Cat Day, it seems. Watch out, 'cause this cat is about to scratch y'all. I'm a hood cat, not your average lounging-on-a-couch slob of a fat brat… I slam a rat, always home runs when I hit them with my baseball bat…
J-147 *Beatbox sounds*
R-49 *Bumping to the beat* Alright, alright, we got you, no more cat names…
J-148 …Yea… anyways… where's the fish?
R-30 That was my lunch. There is no fish in it… it's an energy weapon.
J-149 Of course. Make fun of the cat, then make it drool, then send it to work… How the times have changed… There used to be a time when…
J-150 Purr, we have to go, rats are causing problems.
R-22 I sent your {w} an update. Read the instructions, it packs a big punch now.
J-130 Instructions are for dogs.
`);
// Theo Novac (#1 Cinnamon Street): his node is fixed; his weapons, his big idea
add(`
R-23 Furball! Haha, finally you're here. I worked on the team that enhanced you cats, just before the quake that caused the collapse of Hinoki-to.
R-33 I had to retreat here, over the sea. That place got infested really quick.
J-124 So you're one of them. You could've taken the hunger out, you know.
R-34 Thought you liked food… I'm happy to see some of you decided to stay around and help.
J-151 Yeah, can't complain. I miss lounging all day with my fam tho'. Fortunately, they managed to escape through one of the portals before the big collapse.
R-50 Glad to hear!
J-152 And the others? Your team?
R-41 The rats took some of them. The rest never made it out.
J-153 Terrible days. I hope we will save them!
J-154 Purr, we have to move, rats are out…
J-131 Catch up later, doc. Lock yourself in!
R-24 I built you something: {w}. The rats are going to hate this one. Make sure you keep my node up, so that I can send and receive updates with the OSF crew.
J-126 Yarn? I'm not a kitten, Theo. …What color is it?
R-35 Orange, like you. These will smack those rats down for good. It is made to fit one of the belt connectors. You just have to attach it and turn it on, and they will slam any rat in their way.
J-127 A treat? For me?
R-36 Do NOT eat it, this is made to drag rats in and deatomize them, using antimatter made by a tiny thunderstorm in a capsule charger attached to your belt.
R-51 Don't ever touch the open capsule! It will turn anything it touches into a burst of light. And stay strong on your feet around it, if you're pulled in, you're gone forever!
J-155 Sounds fun! Thanks, doc!
J-128 Oooh, ninja stuff, sounds fun, can't wait to throw these at the vermin!
R-38 Yes, I have to update the system and make use of what is in the air, you don't want to be left without ammo… Gotta get back to work…
J-156 Good ideas all the time, doc. Have fun in the lab, I'm gonna have fun here with these new toys.
J-129 Nobody touches the fur, Theo.
R-40 That is the idea, Purr. It's your fur, but now coated with tiny furion alloy particles that charge up this device with electricity, which amplifies it and sends it as a bolt toward the rats you aim at.
R-26 {w}: we finished an update! You'll love this one.
R-42 I'm also on the brink of figuring out something waaay more helpful, furball.
R-43 Ha! Yees, I got it! I have to get back to work ASAP. Be safe out there!
J-133 Aalright, don't worry about me, doc, I am having fun with all of these new toys!
`);
// the grocer's van; the first snack; the first node whose sound comes on; people lock themselves in
add(`
D-58 Well, no one is starving if you protect them. The grocer's vans are leaving milk, eggs and groceries on the porches. Keep it safe!
J-31 Soo spoiled they are. They could at least pick it up when it arrives. Why do I have to worry about their food too… foood… I am already hungry, gotta get some snacks!
J-32 I see…¶You still have food at the van, one meal for each day.
J-33 These are the last of the nanite snacks, Purr. We have to make more.
J-36 That sound is driving me crazy.
J-37 You built it, that upgrade…
J-38 I built it for rats, and had to be fast. I will upgrade it after clearing this place.
J-39 I will research and try to upgrade the frequency range myself too.
J-157 That's why I keep you around, Mesh. Good decision, the sooner the better!
J-43 They've locked themselves in.
J-44 Nobody should be having to do that.
`);
// the first node he puts up; the first one wrecked, stolen
add(`
J-14 Thaaat-a-meow, so far so good. Gotta set some traps around it later on.
J-15 Well, these rats are messing up more than I thought! I have to move quicker and free this neighborhood.
J-16 You will regret stealing that, you lice bag!
`);
// sunset 1; the steel plates
add(`
J-09 Soon those dirty vermin will come out. It's hunting time!
J-45 Nice little town. Knitted curtains, tank armor walls and Christmas lights…
J-46 Good-spirited people.
J-158 Indeed, keeping up the positivity is a good thing.
`);
// the rats' relay; the first Jammer; the first Litter Box; the first Rat Displacer
add(`
J-51 The rats are building something behind the houses.
J-52 A statue of me?
J-53 A relay. It will silence every node in town.
J-54 So no statue.
J-55 Nice work, Purr!
J-56 I'm just getting started…
J-68 Another relay is being built, Purr.
J-69 Something more to shoot at…
J-47 That jammer can silence me.
J-48 Tempting.
J-49 Purr.
J-50 I'm going, I'm going.
J-57 Behold. The Litter Box.
J-58 Who names these things?
J-59 An artist…
J-117 Where do the rats go?
J-118 Somewhere else. The manual is very short.
J-119 Somebody somewhere is having a terrible day.
`);
// before Bratla comes; a child got away; the first headset, all four
add(`
J-60 That grate weighs ninety kilos. It was lifted with one hand.
J-61 Then I'll use one hand too.
J-62 Your heart rate says both.
J-63 Don't check my heart rate.
J-159 Lucky lice bag…
J-18 Hmm, this device looks different and older than mine, and it has a rat insignia. I thought these got destroyed…
J-94 Four headsets. All four are still sending.
J-19 To the King?
J-95 Further. The signal of these devices is much stronger than mine. I am waiting for Theo and Bom to respond, they should know more.
`);
// the mornings: the porches made it
add(`
J-160 Doing what I can, happy to help!
J-161 Yea, be careful, the vermin are still roaming around!
J-162 I have a name, you know…
R-52 Awww, thank you, Purr!
`);
// days 2 to 5
add(`
J-64 Good morning, houses. Purr stopped {n} rats last night.
J-65 {m}.
J-66 {n}. And he went back for June's milk.
J-67 Leave the milk out of it.
J-05 I need a nap already! Gotta find some catnip, grab a snack, then repair and install more nodes. The vermin made a real mess around here!
J-173 We survived one more night, that was close. Starting to miss those owls and dogs…
J-174 Any message from Theo or Bom?
J-175 Not yet, Purr, nothing about this. They both work on new weapons and upgrades and something I can't pick up. I tried to hack into their house system, but their research lab is cut out of my reach.
J-176 Keep working on it.
J-06 What a night! They'll have to wash the whole hood clean. These rats are dirtier than the sewers. I'm hungry. I wish they had engineered this hunger out too. Gotta grab a snack!
J-07 Slept like a tiger.
J-90 You closed your eyes for nine seconds.
J-91 Best nine seconds of the week.
J-179 Last day before the owls are here. Any news from them?
J-180 Would have said something. Unfortunately, haven't heard from anyone since we arrived here.
J-96 The King is coming up tonight. And the Queen. And everyone they have.
J-08 For one cat?
J-97 For one cat.
J-98 …I should brush.
`);
// the first rat nest raided
add(`
J-163 I know, right? You should get out of this headset and go do some yourself too sometimes… That would be real helpful!
`);
// the evenings and nights
add(`
J-10 Alright, traps are set, nodes are up. I have to watch those sewer grates and look out for new nests!
J-164 The story of the cyber rat can make some sense, Purr. You have to ask Theo and Bom about it.
J-165 Yes, that is the plan.
J-166 Contact Theo and Bom, send them the story the little cyborg rat told us. Put some pressure on Theo especially, he should know, and he should have told us about this…
J-167 On it!
J-168 Get ready, Mesh. Aim and shoot at anything that is scritching, screeching or trying to touch my sensitive ears! Glad I brought this Santa hat, keeps them a bit warmer. It's so chilly out here… Lucky you, having only sensors but no feelings…
J-169 Well, if it makes you feel any better, my sensors can freeze too. Plus, I get jammed, and that is causing bugs, and those hurt my chips…
J-170 Aim and shoot faster then, to warm up that circuit of yours! You could also keep doing research for new tools and weapons, we got the juice for it…
J-11 Hunting time! This is gonna be wild!
J-92 The houses are whispering tonight.
J-12 About what?
J-93 They want us to whisper too.
J-177 Rise and shine, Mesh, it's hunting time!
J-178 Chips shining, frequency risen, sensors checked. Locked and loaded, Purr!
J-13 If this goes wrong, take the van and go.
J-99 I live in your headset, Purr.
J-100 …Right.
J-101 So don't let it go wrong.
J-190 Great, now they'll receive the messages when they wake up.
J-183 Theo asked to speak with you.
J-184 Go on, Theo, I was hoping to hear from you. Was that story true?
R-53 I can't say yet. Make sure you give your best and protect us tonight. Put me on the line when you are close to the cyborg rat.
J-185 Alright, doc, you got it. Any new upgrades would be very much appreciated, these rats are mighty strong!
J-186 Signal went out, he didn't hear you anymore.
`);
// homes back: 10, 20, all; the first weapon at level 6; Purr under 20% health
add(`
J-77 June's house is asking why you stay.
J-78 Tell it I locked the keys in the van.
J-79 The van has no keys.
J-80 Don't tell it that.
J-81 Gus's house says there's fish for you on the porch. Gus says there isn't.
J-82 Who do we believe?
J-83 The house.
J-84 That's all twenty-eight.
J-85 I don't hear anything.
J-86 I know. Nobody needs help.
J-181 I do. I need a big chicken meal with cheese on top and eggs and some milk, and a big pillow by the window above a heater, and a scratch on my back between the shoulders would be reaaaly nice.
J-182 Noted.
J-87 That gun isn't in any manual.
J-88 I improved it while you were talking.
J-89 I was reading you the manual.
J-72 Your health is at twenty percent. Is there anyone I should call?
J-73 My cactus.
J-74 The cactus died in March.
J-75 You let me talk to it all year!
J-76 It seemed to help.
J-171 ARRRRHMEEEEOOOWEEEEOOOOW!
J-172 THAT-A-MEOOW!
`);
// below: the cells, the first time
add(`
J-17 Here we go, Mesh. Wish me luck, the signal is gonna be messy down here.
X-01 Fluff
X-02 Firewall
X-03 Finally, one of the new cats came for us! Watch out for the big rats. The big ones have the keys. Be careful!
X-04 Hey there, buddy! Hang on, no worries, they're no match for my claws!
X-05 Free us, cat, we will help you get rid of these filthy vermin! You have to steal the keys from the big rats. They're too strong and a lot bigger trouble is on the way!
X-06 Why would I trust you? You're a rat like them! Ooh, you have the same rat insignia as the old devices! Why did they lock you up?
X-07 We built those with Professor Humbleton Degrity and the Open Source Foundation after they enhanced us…
X-26 You, at OSF? Stop lying!
X-27 No lies, cat. We were the first enhanced ones. Us five are the only survivors out of 100 who got stolen by RattleCo. Led by Horss Alt Ypocrio, they weaponized new rats, and he genetically engineered himself and a few other humans, and that is how they made these abominations that infested the planet. We're the only survivors of the first enhanced batch that was able to communicate and live in peace and collaboration with humans.
X-28 Never heard this before, I thought everyone there got eaten by rats…
X-29 No, all the companies' employees and all the Elmville people got used for experiments, cyber engineering and genetic mutations, or got turned into slaves along with those who got captured after the war began, few escaped. It's not rats who started this, it was the greed and evil of Horss Alt Ypocrio.
X-30 I will find out the truth, rat. You better not lie to me!
X-31 Better find it fast, cat, 'cause those rats will have a lot more power soon, and you won't be able to stop that!
`);
// the finale; Purr falls; the town is lost
add(`
J-102 I lose you down there, Purr.
J-20 Then leave a light on.
J-103 Purr. Purr, get up.
J-21 Five more minutes.
J-104 Okay. I'll wake you.
J-105 Purr, I can't hear the houses any…
J-106 Mesh? …Mesh.
`);
// the rescue
add(`
X-20 Purr. I can hear you.
X-21 There's no signal down here.
X-22 There is now. The houses are passing it down, one to the next.
X-08 Then pass this back up: their cats are coming home.
X-09 Thank you, friend! We did our best, but we stood no chance! We want to join the resistance with you, it is the least we can do!
X-23 Elsie's house is asking about Fluff.
X-32 No worries, friend, you did your best! Glad to hear the willingness. Go home for now, rest, eat well, purr with your family and protect them, that is the resistance!
X-10 Go on, friends. Mesh already scanned all of you, and we'll send some devices and weapons to help you protect the whole hood.
X-11 Thanks, Purr, that would be great. Whenever you need us, we're ready to help anywhere else.
X-12 You opened it! I thought you didn't trust rats.
X-13 I don't. Mind the step, it's slippery.¶Mesh, put doc on the line.
X-33 Doc is on the line.
X-34 What is the name of your first doctor at OSF, rat? Why would we trust you?
X-35 Degrity… Humbleton Degrity. It's us, thick skull, look at us!
X-36 We tracked you here, doc, we know it is you. We stood no chance to fight Horss and RattleCo on our own… We barely made it out and got tracked by this dirty rat clan a few weeks ago. More will come after us… We have to hurry and move, we're too few to stand up against what they sent!
X-37 It's them, Purr, they're just like you… and they knew Professor Degrity. No one knew about their involvement in the Mesh OS program besides me and Degrity. We have to get to work ASAP, bring them in!
X-14 About time, cat, otherwise I would have made you…
X-15 Ooh, now you got a voice? Cool down, meathead.
X-17 Got {n} of your headsets back. Some idiots were wearing them.
X-18 That's ours. That's ours too. But this little piece here… we never built that.
X-38 Puuurr, Puurr, fast, help, rats are here…
X-39 Whaat? Fast, let's go up! What is happening, Mesh, how did this escape you?
X-40 That is all I got too. His house was cut out somehow, there was no alarm from the node.
X-19 All of you, go to my van. Mesh, open it and unlock the armory for them. Peer, take this and go guard Theo's house, the rest will join you there.
X-41 The van is on its way here. They just have to get out and arm themselves, it will take them to Theo's house.
X-42 Ping, Buffer, Firewall, Toast… No one else knows these names and besides, why would we have been locked up here? The cat saw the other rats torture us…
X-43 They're still rats until they prove themselves to me. I can't trust them, doc, but if you do, I will do as you say.
X-44 Bring it on anytime, vermin!
X-45 Friends, cut it out, there is no time.
X-46 No worries, doc.
X-47 We're on our way now.
`);
// the end, up in the street
add(`
J-107 Every porch light in town is on, Purr. All but Bom's.
J-22 Still no news from the owls?
J-187 No, nothing.
J-188 No wonder… those devices were being intercepted all the time.
J-110 Movement detected around the houses neighboring Bom's house. Big rats, Purr, and a lot of small ones too!
J-189 On my way! Lock and load all weapons, aim and shoot fast, make sure not to hit Bom!
`);
// the Summer Edition has no presents, no Christmas lights and no Santa hat
if (!__XMAS__) {
  LINES['J-28'] = 'Yup, five days. There will be snacks, if they have any food left.';
  LINES['J-45'] = 'Nice little town. Knitted curtains and tank armor walls…';
  LINES['J-168'] = 'Get ready, Mesh. Aim and shoot at anything that is scritching, screeching or trying to touch my sensitive ears!';
}
// (v58) The talks: who says which line, in order. No mark: Purr; * the Mesh; ~ Peer; ^ the cat; + the other good rat; (v68) & three at once; (v60) = Theo Novac;
// % Bom Tuinn; @ whoever it is told with (o.by: a Royal, or a neighbor)
export const TALKS = {
  van: 'J-23 *J-24 J-25 *J-26 J-27 *J-28 J-29 *J-30 J-134 *J-135 J-136 J-03', day1: '*D-05', alva: '@R-02 J-04',
  bom: '%R-19 J-137 %R-44 J-138 %R-45 J-120 %R-28', laser: '%R-20', hairball: '%R-20 J-121 %R-46 J-140 %R-29 J-141',
  fishbone: '%R-47 J-142 *J-143 J-144 *J-145 %R-48 J-146 *J-147 %R-49 J-148 %R-30 J-149 *J-150', manual: '%R-22 J-130',
  theo: '=R-23 =R-33 J-124 =R-34 J-151 =R-50 J-152 =R-41 J-153 *J-154 J-131', yarn: '=R-24 J-126 =R-35', bomb: '=R-24 J-127 =R-36 =R-51 J-155',
  shuriken: '=R-24 J-128 =R-38 J-156', static: '=R-24 J-129 =R-40', idea: '=R-26 =R-42 =R-43 J-133',
  milk: '*D-58 J-31 *J-32', snack: '*J-33', sound: 'J-36 *J-37 J-38 *J-39 J-157', lock: '*J-43 J-44', steel: 'J-45 *J-46 J-158',
  jam: '*J-47 J-48 *J-49 J-50', relay: '*J-51 J-52 *J-53 J-54', relayDown: '*J-55 J-56', relay2: '*J-68 J-69',
  vac: 'J-117 *J-118 J-119', box: 'J-57 *J-58 J-59', hand: '*J-60 J-61 *J-62 J-63', sets: '*J-94 J-19 *J-95',
  dawn2: '*J-64 J-65 *J-66 J-67 J-05', dawn3: 'J-173 J-06', dawn3b: 'J-173 J-174 *J-175 J-176 J-06', dawn4: 'J-07 *J-90 J-91', dawn5: 'J-179 *J-180 *J-96 J-08 *J-97 J-98',
  dusk1: 'J-09', dusk2: 'J-10', dusk3: 'J-11', dusk4: '*J-92 J-12 *J-93', dusk5: 'J-13 *J-99 J-100 *J-101',
  tale: '*J-164 J-165 J-166 *J-167', night2: 'J-168 *J-169 J-170', night4: 'J-177 *J-178', night5: '*J-183 J-184 =R-53 J-185 *J-186',
  low: '*J-72 J-73 *J-74 J-75 *J-76 J-171 *J-172', six: '*J-87 J-88 *J-89',
  home10: '*J-77 J-78 *J-79 J-80', home20: '*J-81 J-82 *J-83', home28: '*J-84 J-85 *J-86 J-181 *J-182',
  below: '*J-102 J-20', fell: '*J-103 J-21 *J-104', lost: '*J-105 J-106',
  cats: '^X-03 X-04', cell: '~X-05 X-06 ~X-07 X-26 ~X-27 X-28 ~X-29 X-30 ~X-31',
  open: '*X-20 X-21 *X-22 X-08', fluff: '^X-09 *X-23 X-32 X-10 ^X-11', peer: '~X-12 X-13', doc: '*X-33 =X-34 ~X-35 ~X-42 ~X-36 =X-37 X-43', xeti: '+X-14 ~X-15 X-44 =X-45 &X-46 X-47',
  back: 'X-17 ~X-18', help: '%X-38 X-39 *X-40 X-19 *X-41', end: '*J-107 J-22 *J-187 J-188', attack: '*J-110 J-189',
};
export const line = (code) => LINES[code] || '';
export const PURR_COL = '#ff8a3d';
// (v58) the Mesh, Purr's partner, in the talks (what it tells him as a system comes as MESH OS)
export const MESH = { n: 'MESH', c: '#4fe3ff', s: 'net' };
// the other speakers in the cells and the rescue: Peer, the cat who speaks for the cats (named by X-01) and the good
// rat who speaks besides Peer (X-02: Firewall)
export const PEER = { n: 'PEER', c: '#5aa9ff', s: 'peer' };
export const CAT = () => ({ n: line('X-01') || 'CAT', c: '#e8a93a', s: 'cat' });
export const GRAT = () => ({ n: line('X-02') || 'GOOD RAT', c: '#5cc46b', s: 'grat' });
export const TRIO = { n: 'TOAST · PEER · PURR', c: '#5aa9ff', s: 'peer' }; // (v68: X-46, three of them at once)
// (v60) the two inventors, and any other neighbor who talks with him
export const THEO = { n: 'THEO NOVAC', c: '#ffd24a', s: 'folk' }, BOM = { n: 'BOM TUINN', c: '#ffd24a', s: 'folk' };
export const folk = (n) => ({ n, c: '#ffd24a', s: 'folk' });
const WHO = (m) => ({ '*': MESH, '~': PEER, '^': CAT(), '+': GRAT(), '=': THEO, '%': BOM, '&': TRIO }[m]);

// a child's codes: children 1 to 4 have name, arrival (child, Purr, child; the Mesh has a word at the third's), back again, hurt, last
// words, Purr's answer (G-01 to G-32, eight each); child 5 the same without "back again" (G-33 to G-39)
const g = (n) => `G-${String(n).padStart(2, '0')}`;
export function kidCodes(i) { // i: 1..5
  const b = (i - 1) * 8 + 1;
  return i < 5 ? { name: g(b), arrive: `@${g(b + 1)} ${g(b + 2)} ${i === 3 ? '*G-57 ' : ''}@${g(b + 3)}`, back: g(b + 4), hurt: g(b + 5), last: `@${g(b + 6)} ${g(b + 7)}` }
    : { name: g(33), arrive: '@G-34 G-35 @G-36', back: '', hurt: g(37), last: '@G-38 G-39' };
}
// (v51, 21 Dec) the King's and Queen's codes (their names are the names list's N-08 and N-09, BOSSES in config.js): the
// first meeting (Royal, Purr, Royal), going below to heal on night 5, the gates slamming in the finale (the King), the
// finale at her lair (the Queen), the other one falling, last words and Purr's answers (the Queen gets two)
export const ROYAL_CODES = {
  king: { arrive: '@G-40 G-41 @G-42', heal: '@G-43 G-58', gates: '@G-44 G-59', mate: '@G-45 G-60', last: '@G-46 G-47' },
  queen: { arrive: '@G-48 G-49 @G-50', heal: '@G-51', lair: '@G-52', mate: '@G-53 G-60', last: '@G-54 G-55 G-56' },
};
const ROYAL_COL = { king: '#ff3366', queen: '#ffc93c' }; // (their health bars' colours)

export class Story {
  constructor(G) { this.G = G; this.told = new Set(); this.late = []; this.free = -99; this.L = LINES; } // (L: so a test can fill in sample lines)
  reset() { this.told.clear(); this.late.length = 0; this.free = -99; }
  // a J line, once per run (v51, 21 Dec: Purr's own lines hold the fight while they show, add-on 3)
  tell(code, o = {}) { if (this.told.has(code)) return; this.told.add(code); this.say('PURR', line(code), { pause: true, ...o }); }
  // (v58) A talk of several boxes, once per run. o.now: at once, after what has just been said (it answers it). The others wait
  // their turn (update), so that there is some play between two talks, and below until the Mesh can reach Purr; then they
  // come before anything else in the line. o.soon: ahead of the others that wait; o.ttl: after so many seconds it is too
  // late for it, and the next occasion counts. (v60) o.go: called when it begins; o.w: the weapon it is about.
  talk(id, o = {}) {
    if (this.told.has(id)) return;
    const G = this.G;
    if (!o.now || (!o.face && this.dead())) { if (id !== 'low' && !this.late.some((q) => q[0] === id)) this.late[o.soon ? 'unshift' : 'push']([id, o, G.time]); return; }
    this.told.add(id);
    if (o.go) o.go();
    this.run(TALKS[id], o);
  }
  // the boxes of a talk, as TALKS writes them: each holds the fight; o.then: called when the last written one shows
  run(s, o = {}) {
    const Q = this.G.ui.q, n = Q.length;
    const T = s.split(' ').map((c) => (c[1] === '-' ? ['PURR', c] : [c[0] === '@' ? o.by : WHO(c[0]), c.slice(1)])).filter((q) => line(q[1]));
    T.forEach(([who, c], k) => this.say(who, line(c), { pause: true, ...o, code: c, then: k === T.length - 1 ? o.then : null }));
    if (o.front) Q.unshift(...Q.splice(n));
    if (!T.length && o.then) o.then();
  }
  dead() { const G = this.G; return G.mode === 'play' && G.purr.layer === 'sewer' && (!G.hasSignal || G.st.phase === 'finale'); }
  waits(id) { return this.told.has(id) || this.late.some((q) => q[0] === id); }
  update() {
    const G = this.G, u = G.ui, t = G.time, s = G.st, q = this.late[0];
    if ((u.cur && u.cur.pause) || u.q.some((m) => m.pause)) this.free = t; // (when the last talk ended: with the pause for story, when it began, as no time goes by meanwhile)
    // (v60) what Peer told him in the cells: Purr and the Mesh come back to it at sunset 2, or later, once he is up in the street again
    if (G.prison.met && !s.endless && G.purr.layer === 'surface' && (s.cycle > 2 || (s.cycle === 2 && G.isNight())) && !this.waits('tale')) this.talk('tale', { soon: 1 });
    if (!q || this.dead()) return;
    if (t > q[2] + (q[1].ttl || 1e9)) { this.late.shift(); return; }
    if (t < q[2] + 1 || t < this.free + (q[1].soon ? 6 : 14)) return;
    this.late.shift(); this.talk(q[0], { ...q[1], now: 1, front: 1 });
  }
  // who: 'PURR', one of the Royals (a child, or the King or Queen: v51), or a speaker above
  // o.pause: the line holds the fight while it shows (v51, 21 Dec, the owner's add-on 3: conversations and Purr's own
  // lines; shouts don't); o.then: called when the line shows (or at once if it is empty)
  say(who, text, o = {}) {
    if (!text) { if (o.then) o.then(); return; }
    if (o.pause) this.free = this.G.time;
    const sp = who === 'PURR' ? { n: 'PURR', c: PURR_COL, s: 'purr' } : !who.B ? who : who.child ? { n: who.B.name, c: '#' + who.col.toString(16).padStart(6, '0'), s: 'kid' } : { n: who.B.name, c: ROYAL_COL[who.kind], s: 'royal' };
    this.G.say(sp.n, text.replace('{n}', o.n ?? '').replace('{m}', o.m ?? '').replace('{w}', o.w ?? ''), { story: sp.s, col: sp.c, peer: sp.s === 'peer', prio: o.prio ?? 2, force: !!o.force, pause: !!o.pause, code: o.code, tk: o.tk, then: o.then });
  }
}

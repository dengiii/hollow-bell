// Every readable document in the Hall. `voice` picks the TTS profile used by
// "Read aloud"; pages are shown one at a time.

export const DOCS = {
  dispatch: {
    title: 'Dispatch Printout', voice: 'reader', paper: 'printout',
    pages: [
      'PORT CALDER EMERGENCY DISPATCH\nCALL LOG — THU 29 OCT 1998\n\n23:52  Emergency line, Vesper Hall. One ring. No speech.\n23:53  Every internal extension in the building calls this desk. Forty-one lines. All of them ringing back.\n23:55  Sgt. A. Dunne, by radio: "The bells. They won\'t stop."\n23:57  Unit 9 (VOSS, M.) assigned.',
      'NOTE, typed beneath:\n\nCaller is certain he heard the Hall\'s bell. Maintenance confirms the bell has not been rung since 1971. The rope was cut that year, on the order of the Council.',
    ],
  },
  quarantine: {
    title: 'Meridian Health Notice', voice: 'reader', paper: 'notice',
    pages: [
      'MERIDIAN BIOLOGIC\nin partnership with the City of Port Calder\n\nSEASONAL INFLUENZA — REMAIN CALM\n\nResidents may experience ringing in the ears, fever, sensitivity to noise, and restlessness at night.',
      'Do not gather in groups.\n\nIf a family member insists on walking toward the sound of bells, do not obstruct them. Telephone our care line and wait in a different room.\n\nWe are listening.',
    ],
  },
  watchlog: {
    title: "Watch Constable's Log", voice: 'reader', paper: 'log',
    pages: [
      'Oct 26. Third officer sent home with earache. Meridian people given the council chamber. Chief says it is a favour to the late Mayor.\n\nOct 28. Roe ordered the gallery stair locked. The Watchman\'s key goes in the Records safe, not on my belt.',
      'Oct 29, 21:10. Penny refuses to write the safe combination anywhere. Left me a riddle instead.\n\n23:40. Someone is humming in the cells. We have nobody in the cells.\n\n23:50. If you are reading this: this room has a stout door and I have never heard anything come through it.',
    ],
  },
  safememo: {
    title: 'Note from Records', voice: 'reader', paper: 'note',
    pages: [
      'Sam —\n\nI will NOT put numbers on paper. You have been warned about the numbers.\n\nJust remember the minute the old girl\'s heart stopped. You see her every time you cross the atrium. Four dials, hours then minutes.\n\n— Penny',
    ],
  },
  courier: {
    title: 'Courier Docket', voice: 'reader', paper: 'form',
    pages: [
      'LANTERN STREET COURIERS\nCold-chain delivery. Signature required.\n\n40 vials. "Resonance culture LZ-7. Do not agitate."\nConsignee: Dr. L. Ashby, c/o Office of the Mayor.',
      'Received: 11 October 1998.\n\nClerk\'s pencil, underlined twice:\n"Mayor Halloran died on the SEVENTH. Who signed this for him?"',
    ],
  },
  notebook: {
    title: "Dunne's Notebook", voice: 'dunne', paper: 'log',
    pages: [
      'Things I have learned tonight.\n\nThe ones lying down are not all finished. Anything that falls without bleeding much, watch it. Aim low.\n\nThe ones without eyes hear a boot from across a room. Walk. I mean walk.',
      'A shot to the head up close ends it. From far off, don\'t waste the round.\n\nThe riot gun is in the cage in evidence. Locker key went downstairs with the coroner for her inquest.\n\nIf you find my daughter\'s number in the back of this: don\'t call it yet.',
    ],
  },
  meridian: {
    title: 'Meridian Memorandum', voice: 'ashby', paper: 'notice',
    pages: [
      'To: Chief A. Roe\nFrom: Dr. L. Ashby\nRe: LAZARET-7\n\nYour department will provide access and discretion. In exchange the city receives a prophylactic of remarkable promise.',
      'You ask what the ringing is. The culture is not deaf, Chief. It grows toward a particular tone, and subjects so grown will move as one toward it.\n\nThe frequency of your old bell is, almost to the hertz, the frequency I require. Imagine my delight.',
      'But the bell must never be struck. At full voice it does not call them.\n\nIt shatters them.\n\nI would prefer you forget that sentence.',
    ],
  },
  roe: {
    title: "Chief Roe's Letter", voice: 'reader', paper: 'note',
    pages: [
      'Whoever sits in my chair next:\n\nI took the sun half off the council gate so that nothing could be let out of that room. It is in the drawer beneath my grandfather\'s scale.',
      'The scale opens for one thing. Fourteen rang the bell in 1871. Give the empty pan their number and the drawer will give you what I hid, and the revolver I never had the nerve to use.\n\nI am so sorry about all of it.\n— A. Roe',
    ],
  },
  intake: {
    title: 'Evidence Intake Sheet', voice: 'reader', paper: 'form',
    pages: [
      'E-204  One vial, "antigen". Seized from Meridian van.\nE-205  Riot shotgun, Warden pattern. CAGE 2. Key held by Coroner pending inquest.\nE-206  41 handbells. Seized from a residential address. Packed in cotton.\nE-207  Plant room key. Returned to hook.',
    ],
  },
  boilercard: {
    title: 'Boiler Maintenance Card', voice: 'reader', paper: 'form',
    pages: [
      'RESTORING THE MAIN BUS\n\n1. Fit the main cartridge fuse.\n2. Manifold pressure must read  I: 3   II: 1   III: 2.\n3. Close the breaker.',
      'Wheel A feeds gauges I and II.\nWheel B feeds gauges II and III.\nWheel C feeds gauges III and I.\n\nEach turn raises both by one. A gauge at three dumps to zero on the next turn. The red drain handle zeroes everything.',
    ],
  },
  coroner: {
    title: "Coroner's Notes", voice: 'reader', paper: 'log',
    pages: [
      'Inventory of the drawers, 29 Oct.\n\nNo. 7: male, electrician, Facilities. Effects: one rag, one pencil, one cartridge fuse. He was carrying it to the plant room when it happened.',
      'I certified every one of them dead. By eleven o\'clock I was no longer certain of that, and by half past I had stopped opening drawers I did not need to open.\n\nLocker key for evidence is on my desk. God help whoever wants a gun.',
    ],
  },
  ashby: {
    title: 'Dictation Transcript', voice: 'ashby', paper: 'printout',
    pages: [
      'Dictation, L. Ashby.\n\nThe antigen, drawn into any clean syringe, serves as a serum. It will hold a recently exposed subject. For a time. Perhaps for good.',
      'Crucially it must be given BEFORE the subject hears the tone at strength. The Hall\'s public address is wired to my recording. It needs only mains power.\n\nSomeone will be kind enough to restore it.',
    ],
  },
  plaque: {
    title: 'Memorial Plaque', voice: 'narrator', paper: 'plaque',
    pages: [
      'IN THE FEVER WINTER OF 1871\nFOURTEEN CITIZENS CLIMBED THIS TOWER\nAND RANG WITHOUT CEASING FOR ONE NIGHT.\n\nIN THE MORNING THE SICK LAY STILL\nAND THE LIVING COULD SLEEP.',
    ],
  },
  bellwright: {
    title: "Bellwright's Tag", voice: 'reader', paper: 'note',
    pages: [
      'Tied to the lever with wire:\n\n"Rope rehung 28 Oct, 1998, on private instruction of A. Roe.\n\nOne pull and she speaks for a full minute. Let her rest between, or the headstock will crack."',
    ],
  },
};

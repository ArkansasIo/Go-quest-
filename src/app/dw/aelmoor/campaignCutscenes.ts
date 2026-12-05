import type { Cutscene } from './interfaceKit';

/**
 * Expanded Lanterns of Aelmoor campaign cinematics. Each shot uses the in-engine
 * 640x360 pixel-art painter, so scenes work offline and are included in Vite builds.
 */
export const CAMPAIGN_CUTSCENES: Cutscene[] = [
    { id: 'elderwood-call', title: 'THE CALL OF ELDERWOOD', trigger: 'level:3', shots: [
        { text: 'In Elderwood, the last Lantern Warden calls thee beneath the ancient boughs.', sky: [ '#193c4a', '#80b86b' ], scene: 'hills' },
        { text: 'The roots remember the first oath: twelve lights, twelve kingdoms, one promise.', sky: [ '#122c30', '#4d7950' ], scene: 'stars' },
        { text: 'Take this ember. It is small, but the darkness has learned to fear it.', sky: [ '#301b16', '#e7a13b' ], scene: 'fire' },
    ] },
    { id: 'hollowmere-lament', title: 'THE LAMENT OF HOLLOWMERE', trigger: 'level:6', shots: [
        { text: 'The road sinks into Hollowmere, where drowned bells toll beneath the mist.', sky: [ '#152b42', '#66828c' ], scene: 'sea' },
        { text: 'A forgotten shrine stirs. Something beneath the water speaks thy name.', sky: [ '#101b32', '#405d76' ], scene: 'stars' },
    ] },
    { id: 'thornwood-crown', title: 'THE THORNWOOD CROWN', trigger: 'level:9', shots: [
        { text: 'Thornwood closes around the old royal road. Every briar bears a silver thorn.', sky: [ '#163b29', '#8aa45a' ], scene: 'hills' },
        { text: 'The Briarqueen guards a page of the Ember Codex, and she has awakened.', sky: [ '#24152b', '#743a57' ], scene: 'castle' },
    ] },
    { id: 'greypeak-oath', title: 'THE OATH OF GREYPEAK', trigger: 'level:12', shots: [
        { text: 'At Greypeak, the mountain gates open for the first time in a hundred years.', sky: [ '#26364a', '#a4b4c2' ], scene: 'tower' },
        { text: 'The stone clans offer their hammers. Their oath will be tested in fire.', sky: [ '#321c18', '#c47743' ], scene: 'fire' },
    ] },
    { id: 'sandspire-buried', title: 'THE BURIED SUN', trigger: 'level:15', shots: [
        { text: 'Beyond the dunes, Sandspire rises from a sea of gold and forgotten names.', sky: [ '#9b6639', '#f0c77a' ], scene: 'hills' },
        { text: 'The Dune Devourer coils around the fifth page, beneath a buried city.', sky: [ '#3b251b', '#b76a35' ], scene: 'castle' },
    ] },
    { id: 'saltreach-storm', title: 'STORM OVER SALTREACH', trigger: 'level:18', shots: [
        { text: 'Black sails gather beyond Saltreach. The coast lanterns burn blue.', sky: [ '#132b45', '#7797a9' ], scene: 'sea' },
        { text: 'Captain Verra has taken the sixth page and raised the dead fleet.', sky: [ '#1a1529', '#653b50' ], scene: 'castle' },
    ] },
    { id: 'emberwaste-forge', title: 'THE FORGE THAT NEVER SLEEPS', trigger: 'level:22', shots: [
        { text: 'The Emberwaste glows beneath rivers of molten stone.', sky: [ '#35130d', '#d45b24' ], scene: 'fire' },
        { text: 'Pyrrhax guards the seventh page in the heart of the first forge.', sky: [ '#260b10', '#a82d24' ], scene: 'tower' },
    ] },
    { id: 'frostmarch-whiteout', title: 'THE WHITEOUT', trigger: 'level:26', shots: [
        { text: 'Frostmarch falls silent. Even the wind has frozen along the pass.', sky: [ '#344b65', '#dcecf2' ], scene: 'hills' },
        { text: 'A shape moves beneath the ice: Isvara, keeper of the eighth page.', sky: [ '#132b45', '#83b6ce' ], scene: 'sea' },
    ] },
    { id: 'verdantdeep-awakening', title: 'THE ROOTS REMEMBER', trigger: 'level:30', shots: [
        { text: 'The Verdant Deep is older than the kingdoms. Its roots reach every shore.', sky: [ '#123b2a', '#5ca86a' ], scene: 'hills' },
        { text: 'The Old Idol wakes, and the forest bends toward the Duskmoor.', sky: [ '#17271d', '#566d3c' ], scene: 'tower' },
    ] },
    { id: 'ashenbarrows-procession', title: 'THE PROCESSION OF ASH', trigger: 'level:35', shots: [
        { text: 'Across the Ashen Barrows, dead kings rise to march beneath a red moon.', sky: [ '#211a28', '#8b4650' ], scene: 'castle' },
        { text: 'Vael Morrow carries the tenth page in a crown of funeral iron.', sky: [ '#170d18', '#642637' ], scene: 'fire' },
    ] },
    { id: 'silverhaven-mirror', title: 'THE MIRROR WAR', trigger: 'level:40', shots: [
        { text: 'Silverhaven shines like a second sky, but every reflection is watching.', sky: [ '#293e61', '#c4d9e8' ], scene: 'stars' },
        { text: 'Serrin steps from the mirror with the eleventh page and thy own face.', sky: [ '#171326', '#73568d' ], scene: 'tower' },
    ] },
    { id: 'duskmoor-approach', title: 'THE LONG NIGHT', trigger: 'level:45', shots: [
        { text: 'Eleven pages unite. The Dusk Bridge rises over a sea of shadow.', sky: [ '#100d24', '#4d315f' ], scene: 'sea' },
        { text: 'At the end of the bridge waits the Dusk Citadel, where the last lantern is chained.', sky: [ '#090713', '#512039' ], scene: 'castle' },
        { text: 'The Dusk King has watched thy journey from the beginning.', sky: [ '#08060f', '#31132e' ], scene: 'tower' },
    ] },
    { id: 'dawn-after-dusk', title: 'AELMOOR AT DAWN', trigger: 'level:50', shots: [
        { text: 'The final page burns bright. The long night breaks across the kingdoms.', sky: [ '#251b48', '#f2a85c' ], scene: 'fire' },
        { text: 'Bells ring from Elderwood to Silverhaven. The twelve lanterns shine again.', sky: [ '#315b78', '#f5d18a' ], scene: 'castle' },
        { text: 'The realm is not healed in a day, but hope has returned to Aelmoor.', sky: [ '#4a83a0', '#f8e2a2' ], scene: 'hills' },
    ] },
];

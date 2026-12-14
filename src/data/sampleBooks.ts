import type { BookRecord } from '../types';
import { countWords } from '../utils/textUtils';

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function makeChapter(id: string, index: number, title: string, html: string) {
  const plainText = stripHtml(html);
  return {
    id,
    index,
    title,
    html,
    plainText,
    wordCount: countWords(plainText),
  };
}

const classicCh1 = `
<p>It is very seldom that mere ordinary people like John and myself secure ancestral halls for the summer. A colonial mansion, a hereditary estate, I would say a haunted house, and reach the height of romantic felicity—but that would be asking too much of fate! Still I will proudly declare that there is something queer about it. Else, why should it be let so cheaply? And why have stood so long untenanted?</p>
<p>John laughs at me, of course, but one expects that in marriage. John is practical in the extreme. He has no patience with faith, an intense horror of superstition, and he scoffs openly at any talk of things not to be felt and seen and put down in figures. John is a physician, and perhaps—I would not say it to a living soul, of course, but this is dead paper and a great relief to my mind—perhaps that is one reason I do not get well faster.</p>
<p>You see he does not believe I am sick! And what can one do? If a physician of high standing, and one's own husband, assures friends and relatives that there is really nothing the matter with one but temporary nervous depression—a slight hysterical tendency—what is one to do? So I take phosphates or phosphites—whichever it is, and tonics, and journeys, and air, and exercise, and am absolutely forbidden to work until I am well again.</p>
<blockquote><p>Personally, I disagree with their ideas. Personally, I believe that congenial work, with excitement and change, would do me good. But what is one to do?</p></blockquote>
<p>The most beautiful place! It is quite alone, standing well back from the road, quite three miles from the village. It makes me think of English places that you read about, for there are hedges and walls and gates that lock, and lots of separate little houses for the gardeners and people. There is a delicious garden! I never saw such a garden—large and shady, full of box-bordered paths, and lined with long grape-covered arbors with seats under them.</p>
<p>There were greenhouses, too, but they are all broken now. There was some legal trouble, I believe, something about the heirs and coheirs; anyhow, the place has been empty for years. That spoils my ghostliness, I am afraid, but I don't care—there is something strange about the house—I can feel it. I even said so to John one moonlight evening, but he said what I felt was a draught, and shut the window.</p>
`;

const classicCh2 = `
<p>I never saw a worse paper in my life. One of those sprawling flamboyant patterns committing every artistic sin. It is dull enough to confuse the eye in following, pronounced enough to constantly irritate and provoke study, and when you follow the lame uncertain curves for a little distance they suddenly commit suicide—plunge off at outrageous angles, destroy themselves in unheard of contradictions.</p>
<p>The color is repellent, almost revolting; a smouldering unclean yellow, strangely faded by the slow-turning sunlight. It is a dull yet lurid orange in some places, a sickly sulphur tint in others. No wonder the children hated it! I should hate it myself if I had to live in this room long.</p>
<p>There comes John, and I must put this away—he hates to have me write a word. We have been here two weeks, and I haven't felt like writing before, since that first day. I am sitting by the window now, up in this atrocious nursery, and there is nothing to hinder my writing as much as I please, save lack of strength.</p>
<p>Out of one window I can see the garden, those mysterious deep-shaded arbors, the riotous old-fashioned flowers, and bushes and gnarly trees. Out of another I get a lovely view of the bay and a little private wharf belonging to the estate. There is always a beautiful shaded lane that runs down there from the house. I always fancy I see people walking in these numerous paths and arbors, but John has cautioned me not to give way to fancy in the least.</p>
<p>He says that with my imaginative power and habit of story-making, a nervous weakness like mine is sure to lead to all manner of excited fancies, and that I ought to use my will and good sense to check the tendency. So I try. I think sometimes that if I were only well enough to write a little it would relieve the press of ideas and rest me. But I find I get pretty tired when I try.</p>
`;

const essayCh1 = `
<p>Modern software rarely asks whether an interruption was worth the silence it shattered. Walk into a sunlit courtyard designed by a deliberate architect and your nervous system recalibrates within seconds: the limestone absorbs glare, the colonnade frames a sliver of sky, and the water basin holds a quiet, unhurried reflection. Digital reading environments, by contrast, are too often built like crowded transit terminals—every margin clamoring for a click, every paragraph competing with an ephemeral notification.</p>
<p>To read deeply is to enter a sustained, luminous conversation across centuries. Yet sustained attention is neither a moral virtue nor a fixed genetic trait; it is an ecological phenomenon shaped by the tools immediately around us. When a dictionary forces you to leave the page, switch tabs, and navigate ad-laden search results, the fragile thread of comprehension snaps. The reader loses not merely five seconds, but the entire mental scaffolding erected over the preceding three pages.</p>
<blockquote><p>Frictionless comprehension is not the elimination of effort; it is the elimination of irrelevant detours so that cognitive effort stays anchored inside the text.</p></blockquote>
<p>Consider how philologists and Renaissance humanists actually read. They kept commonplace books beside their folios—slim, portable notebooks where resonant phrases, unfamiliar idioms, and marginalia accumulated over decades. Reading was active, tactile, and recursive. An unfamiliar word did not halt the inquiry; it invited a brief, perspicacious pause that enriched every subsequent encounter with the author's cadence.</p>
<p>When we design a smart reading browser today, our ambition should be curatorial restraint. Typography must breathe with generous leading and disciplined measure—roughly sixty-five to seventy-five characters per line—so the eye glides from the end of one line to the beginning of the next without conscious strain. Color should serve paper-like calm rather than spectacle, reserving high-contrast accents strictly for moments of intentional action.</p>
`;

const essayCh2 = `
<p>Language is inherently polysemous: a single word shifts hue depending on the company it keeps. Look up the word "economy" in a nineteenth-century naturalist's treatise and you will not find stock markets or central banks; you will find the intricate, self-regulating balance of a woodland ecosystem. Look up "nice" in Jane Austen and it denotes scrupulous precision rather than casual amiability.</p>
<p>Traditional lookup tools flatten this nuance into an exhaustive, unranked catalog of historical senses, forcing the reader to play detective mid-sentence. Context-aware lexicography inverts the sequence. By inspecting the exact sentence surrounding a tapped word, a reader receives immediate clarity on what the author meant right here, followed closely by classical etymology, pronunciation, and an effortless bridge to long-term retention.</p>
<p>Spaced repetition completes the loop. Psychologists since Hermann Ebbinghaus have documented the steep forgetting curve that erases newly encountered vocabulary within forty-eight hours unless actively recalled. Yet flashcards divorced from lived reading feel sterile and mechanical. When a review card resurfaces the exact literary sentence where you first paused, episodic memory fuses with semantic memory—and the word becomes permanently yours.</p>
<p>Ultimately, the finest reading instrument disappears when you do not need it and materializes instantaneously when curiosity strikes. Scroll downward and the browser chrome recedes into quiet margins; tap an enigmatic word and a crisp card rises with phonetic audio and contextual insight; highlight a knotty philosophical paragraph and invite a plain-spoken explanation without ever abandoning the chapter.</p>
`;

const observatoryCh1 = `
<p>From the stone terrace of the mountain observatory, the night air arrives crisp and desiccated, stripping away the humid shimmer that blurs stars at sea level. Before the advent of automated charge-coupled sensors, an astronomer's primary instrument was not merely the brass refractor or the finely graduated armillary sphere, but disciplined visual patience—the capacity to sit in freezing darkness until the retina surrendered its daytime expectations.</p>
<p>In the surviving logbooks of nineteenth-century sky surveys, one encounters a remarkable fusion of mathematical rigor and poetic wonder. Observers catalogued double stars with scrupulous angular precision while noting subtle chromatic contrasts: one star glowing with the pale amber of a hearth ember, its companion shining a cold, unmistakable sapphire. Such marginal annotations remind us that empirical measurement and aesthetic perception have always been intertwined.</p>
<blockquote><p>To chart the heavens is to accept that every coordinate is provisional, a quiet dialogue between finite instruments and an inexhaustible horizon.</p></blockquote>
<p>Even today, when orbital telescopes transmit terabytes of multispectral imagery across interplanetary distances, the discipline of careful reading remains indispensable. Data alone never announces its own significance; someone must interpret the anomalies, question inherited paradigms, and translate faint perturbations in a light curve into coherent physical narratives.</p>
`;

export const SAMPLE_BOOKS: BookRecord[] = [
  {
    id: 'sample-yellow-wallpaper',
    title: 'The Yellow Wallpaper',
    author: 'Charlotte Perkins Gilman',
    subtitle: 'Classic Literary Fiction · 1892 Edition',
    format: 'sample',
    coverUrl: '/src/assets/images/cover_classic_fiction_1797203122350.jpg',
    description:
      'A landmark nineteenth-century psychological novella rich with period diction, nuanced irony, and vivid architectural imagery.',
    addedAt: Date.now() - 86400000 * 2,
    isSample: true,
    chapters: [
      makeChapter('yw-ch-1', 0, 'Part I — The Colonial Mansion', classicCh1),
      makeChapter('yw-ch-2', 1, 'Part II — The Nursery Paper', classicCh2),
    ],
    totalWords: countWords(stripHtml(classicCh1)) + countWords(stripHtml(classicCh2)),
  },
  {
    id: 'sample-quiet-attention',
    title: 'The Architecture of Quiet Attention',
    author: 'Elena Vance',
    subtitle: 'Modern Non-Fiction Essay · Reading & Cognition',
    format: 'sample',
    coverUrl: '/src/assets/images/cover_modern_essay_1797203125257.jpg',
    description:
      'An editorial monograph exploring calm software, Renaissance commonplace books, polysemous language, and deep comprehension.',
    addedAt: Date.now() - 86400000,
    isSample: true,
    chapters: [
      makeChapter('qa-ch-1', 0, '01. Spaces Built for Depth', essayCh1),
      makeChapter('qa-ch-2', 1, '02. Context, Memory & Lexicography', essayCh2),
    ],
    totalWords: countWords(stripHtml(essayCh1)) + countWords(stripHtml(essayCh2)),
  },
  {
    id: 'sample-observatory-letters',
    title: 'Letters from the Observatory',
    author: 'Julian Hale',
    subtitle: 'Natural Philosophy · Celestial Monograph',
    format: 'sample',
    coverUrl: '/src/assets/images/cover_observatory_monograph_1797203125672.jpg',
    description:
      'Meditations on nineteenth-century star atlases, optical precision, and the quiet craft of astronomical observation.',
    addedAt: Date.now() - 43200000,
    isSample: true,
    chapters: [
      makeChapter('obs-ch-1', 0, '01. The Terrace at Dusk', observatoryCh1),
    ],
    totalWords: countWords(stripHtml(observatoryCh1)),
  },
];

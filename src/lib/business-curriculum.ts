import type { CuratedLesson } from './safety-curriculum';

const forteSecondBrain = {
  label: 'Tiago Forte: Building a Second Brain, the introductory guide',
  url: 'https://fortelabs.com/blog/basboverview/',
};
const fortePara = {
  label: 'Tiago Forte: P.A.R.A, an introduction',
  url: 'https://every.to/praxis/para-an-introduction-827085',
};

/** First lesson of the digital-first business track. */
export const SECOND_BRAIN_COURSE_ID = 'business-second-brain';

/**
 * Roadmap item 5 (docs/VISION_LEARNING_HUB.md): courses for people who run a
 * digital-first business on Instagram. Each lesson is a free curated course;
 * the whole track is wired into the catalog in one place
 * (`curated-curriculum.ts`), so it can move behind Pro later without
 * rewriting the content.
 */
export const BUSINESS_CURRICULUM: CuratedLesson[] = [
  {
    module: {
      id: SECOND_BRAIN_COURSE_ID,
      title: 'A Second Brain for Your Business',
      description: 'Stop losing good ideas in screenshots, saved posts and DMs. Learn a simple way to capture, sort and reuse what you know so it turns into posts, offers and answers.',
      whyItMatters: 'A small business runs on what its owner knows: customer questions, ideas that worked, prices, supplier notes. When that lives in your head and your camera roll, every post starts from a blank page and every busy week costs you ideas.',
      objectives: [
        'Capture ideas and customer questions in one place you trust',
        'Sort notes by what you are working on, not by topic',
        'Turn saved notes into a post or an offer you actually ship',
        'Keep private business notes private, including from AI',
      ],
      estimatedMinutes: 12,
      difficulty: 'beginner',
      tags: ['creator-economy', 'business', 'knowledge-management', 'productivity'],
    },
    relatedLessons: ['creator-first-100-fans', 'how-language-models-answer'],
    intro: 'A second brain is not an app. It is a habit: write down what is worth keeping, put it where you will find it when you need it, and use it to make things. You can start today with the notes you already have, including your HomieHouse vault.',
    concepts: [
      {
        title: 'Capture in one place',
        explanation: 'Ideas arrive everywhere: a customer\'s DM, a comment that asks the same question for the tenth time, a reel that sparks a product idea. Saving them in five apps means finding them in none. Pick one home for notes and send everything there in a sentence or two, with why it caught your eye. Keep what resonates with your business, not everything you scroll past.',
        analogy: 'A junk drawer in every room is clutter. One labeled drawer by the door is a system.',
      },
      {
        title: 'Sort by what you are working on',
        explanation: 'Tiago Forte\'s PARA method uses four groups. Projects have a goal and a deadline, like a holiday launch. Areas are ongoing duties with a standard to keep, like customer service or bookkeeping. Resources are topics you want to learn about, like pricing or photography. Archives hold anything finished or on hold. When you save a note, ask which project or area it helps. If the answer is none, it is a resource, or it is not worth keeping.',
        analogy: 'A kitchen keeps tonight\'s ingredients on the counter, staples in the cupboard, and the holiday platters in the basement.',
      },
      {
        title: 'Make something, and keep it private until you choose',
        explanation: 'Notes only pay off when they turn into something: a post, an FAQ, a price sheet, an offer. Before you make it, reread the notes on that topic and highlight the one or two lines that matter. In HomieHouse, once you turn on your private vault, your notes are encrypted on your device, so nobody else can read them, us included. Ask Homie never reads the vault on its own. If you want help drafting, paste in only the note you choose to share.',
        analogy: 'Your recipe box stays in your kitchen. You only hand a card to a helper when you want help cooking that dish.',
      },
    ],
    practicalExample: 'Jade sells handmade candles on Instagram. For a month she sends every customer question and product idea to one notes page in her vault, labeled by project: "Spring scents launch" and "Shipping questions". When she plans her launch post, the five questions customers asked most are already in her notes. She turns them into a carousel and a short FAQ, and pastes only the FAQ into Ask Homie to tighten the wording.',
    quickActions: [
      'Choose one place for notes, and move this week\'s saved screenshots and DMs into it',
      'Make one note for your current project and one for your most repeated customer question',
      'Turn one saved note into a post or an FAQ answer this week',
    ],
    summary: 'Capture what matters in one place, sort it by the work it helps, and turn it into something you share. Your notes stay yours, and an AI only sees the note you hand it.',
    quiz: [
      {
        question: 'A customer DMs you the same sizing question for the third time. What is the second-brain move?',
        options: ['Answer and forget it', 'Save the question and your answer in your one notes place', 'Screenshot it into your camera roll', 'Wait until ten people ask'],
        correctIndex: 1,
        explanation: 'Capturing it once in your main notes place turns a repeated question into an FAQ or a post later.',
      },
      {
        question: 'In PARA, where does "Holiday launch, Dec 1" belong?',
        options: ['Projects', 'Areas', 'Resources', 'Archives'],
        correctIndex: 0,
        explanation: 'It has a goal and a deadline, so it is a project. After the launch it moves to the archive.',
      },
      {
        question: 'What is the best way to file a new note?',
        options: ['By the app it came from', 'Alphabetically by topic', 'By which project or area it helps', 'By the date you saved it'],
        correctIndex: 2,
        explanation: 'Sorting by the work a note helps keeps the notes you need now within reach.',
      },
      {
        question: 'What does Ask Homie see from your HomieHouse vault?',
        options: ['Every note, all the time', 'Only notes tagged "public"', 'Nothing, unless you paste in a note you choose to share', 'Your notes after 30 days'],
        correctIndex: 2,
        explanation: 'Vault notes are encrypted on your device. Ask Homie never reads them on its own; it only sees what you hand it.',
      },
    ],
    sources: [forteSecondBrain, fortePara],
  },
];

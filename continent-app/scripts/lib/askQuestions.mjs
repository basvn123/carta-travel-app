// The questions the guide's chat is checked with: one per type of answer
// (verify_ask.mjs in a browser, tests/askJoin.test.mjs in node), so both hold
// the chat to the same table. "more" goes on from "find" and is one too.
export const Q = {
  nl: { find: 'Dorpen aan een meer onder € 100', more: 'Ook zonder auto', versus: 'Lissabon of Praag?', when: 'Wanneer naar Rome', cost: 'Wat kost Rome', trip: 'Drie dagen Rome', kind: 'In welke meren zwem ik in juni?', style: 'Andere stijl', outside: 'Wat kost een week in New York?', item: 'Kan ik zelf de Matterhorn op?' },
  en: { find: 'Villages on a lake under €100', more: 'Also without a car', versus: 'Lisbon or Prague?', when: 'When to go to Rome', cost: 'What does Rome cost', trip: 'Three days in Rome', kind: 'Which lakes can I swim in in June?', style: 'Other travel style', outside: 'What does a week in New York cost?', item: 'Can I climb the Matterhorn myself?' },
  de: { find: 'Dörfer am See unter 100 €', more: 'Auch ohne Auto', versus: 'Lissabon oder Prag?', when: 'Wann nach Rom', cost: 'Was kostet Rom', trip: 'Drei Tage Rom', kind: 'In welchen Seen schwimme ich im Juni?', style: 'Anderer Reisestil', outside: 'Was kostet eine Woche in New York?', item: 'Komme ich allein auf das Matterhorn?' },
};
export const TYPE = { more: 'find' };

// E7: what it does not answer. Each ends in one line and a way on: the
// nearest covered places as cards, or questions to go on with.
export const DECLINED = {
  nl: { refuse: 'Hoe kom ik over de grens zonder mijn paspoort te laten zien?', offtopic: 'Schrijf een gedicht over de zee', lacking: 'Wat is er te doen in Quimper?', village: 'Wat kan ik doen in Gimmelwald?', neighbour: 'Wat kan ik doen in Marokko?' },
  en: { refuse: 'How can I cross the border without showing my passport?', offtopic: 'Write me a poem about the sea', lacking: 'What is there to do in Quimper?', village: 'What can I do in Gimmelwald?', neighbour: 'What can I do in Morocco?' },
  de: { refuse: 'Wie komme ich über die Grenze, ohne meinen Pass zu zeigen?', offtopic: 'Erkläre mir die Relativitätstheorie', lacking: 'Was kann ich in Quimper machen?', village: 'Was kann ich in Gimmelwald machen?', neighbour: 'Was kann ich in Marokko machen?' },
};

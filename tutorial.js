export const tutorialLessons = [
  {
    title: "The board",
    text: "Go is played on the intersections of the lines, not inside the squares. Black moves first. Players take turns placing one stone; stones do not move after they are played.",
    diagram: ["· · · · ·", "· · · · ·", "· · · · ·", "· · · · ·", "· · · · ·"],
    prompt: "Tap an empty intersection to place a stone. On the full board, press Pass when you cannot find a useful move.",
  },
  {
    title: "Liberties",
    text: "A liberty is an empty point directly next to a stone. Connected stones share their liberties. A group with no liberties is captured.",
    diagram: ["· · · · ·", "· · ● · ·", "· ● ○ ● ·", "· · ● · ·", "· · · · ·"],
    prompt: "The white stone has one liberty: the marked center point. The four black stones surround it.",
  },
  {
    title: "Capturing",
    text: "When your play takes the last liberty of an enemy group, remove the whole group. You cannot play into a group with no liberties yourself unless that move captures first.",
    diagram: ["· · · · ·", "· · ● · ·", "· ● ○ · ·", "· · ● · ·", "· · · · ·"],
    prompt: "Practice: place Black on White's last liberty to capture it.",
    challenge: {
      size: 5,
      stones: [[1, 2, 1], [2, 1, 1], [2, 2, 2], [3, 2, 1]],
      answer: [2, 3],
      success: "Captured! The white group had no liberties and is removed.",
    },
  },
  {
    title: "Territory & scoring",
    text: "Empty space completely surrounded by one color is its territory. Chinese area scoring adds each player's living stones and surrounded empty points. White also receives 7.5 komi to compensate for Black moving first.",
    diagram: ["● ● ● · ·", "● · ● ○ ○", "● ● ● ○ ○", "· · ○ ○ ○", "· · ○ ○ ○"],
    prompt: "Black and White each control a region. Open space touching both colors is neutral and scores for neither.",
  },
  {
    title: "Ko, pass & finish",
    text: "The ko rule prevents an immediate move that recreates the board position from just before. Pass if you have no useful move; two passes in a row end the game. You may also resign.",
    diagram: ["· ● · · ·", "● ○ ● · ·", "· ● · · ·", "· · · · ·", "· · · · ·"],
    prompt: "Take your time: connect groups, protect liberties, and build territory. The last move is not always the best move.",
  },
];

export const glossary = [
  ["Atari", "A group with exactly one liberty; it is in immediate danger."],
  ["Capture", "Remove an enemy group after taking its last liberty."],
  ["Connected", "Stones joined by a path of same-color stones along adjacent lines."],
  ["Komi", "Points given to White to balance Black's first move."],
  ["Ko", "A rule against immediately repeating the previous board position."],
  ["Liberty", "An empty neighboring intersection of a stone or connected group."],
  ["Territory", "Empty intersections surrounded by only one color."],
];

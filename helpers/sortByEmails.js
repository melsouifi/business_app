module.exports = (obj1, obj2) => {
  // Helper function to calculate a score based on the presence of fields
  const calculateScore = (obj) => {
    let score = 0;

    // Increment score for each email and social link present
    if (obj["email 1"]) score++;
    if (obj["email 2"]) score++;
    if (obj["email 3"]) score++;
    if (obj["Facebook"]) score++;
    if (obj["YouTube"]) score++;
    if (obj["Instagram"]) score++;
    if (obj["LinkedIn"]) score++;

    return score;
  };

  // Calculate scores for obj1 and obj2
  const score1 = calculateScore(obj1);
  const score2 = calculateScore(obj2);

  // Compare scores
  if (score1 > score2) {
    return -1; // Higher score comes first
  } else if (score1 < score2) {
    return 1; // Lower score comes later
  } else {
    return 0; // Same score, maintain original order
  }
};

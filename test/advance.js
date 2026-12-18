'use strict';

// Dans les scénarios sur plusieurs jours, toucher le soleil à chaque fin de nuit.
module.exports = function advanceWithSun(game, seconds) {
  const end = game.time + seconds;
  while (end - game.time > 1e-8 && !game.ended) {
    game.tick(end - game.time);
    if (!game.state.evening) return;
    game.sunrise();
  }
};

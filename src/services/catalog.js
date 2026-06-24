const ITEMS = {
  sword: {
    itemId: "sword",
    price: 100,
  },
  shield: {
    itemId: "shield",
    price: 100,
  },
  potion: {
    itemId: "potion",
    price: 25,
  },
};

function getItem(itemId) {
  return ITEMS[itemId] || null;
}

module.exports = {
  getItem,
};

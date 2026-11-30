import { randomInt } from "node:crypto";

// Makes a random 10-digit account number
const generateAccountNumber = () => {
  let number = "";
  for (let i = 0; i < 10; i++) {
    number += randomInt(0, 10);
  }
  return number;
};

export default generateAccountNumber;
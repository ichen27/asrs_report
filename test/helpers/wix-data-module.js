import { createWixDataMock } from './wix-data-mock.js';

let active = createWixDataMock();

export function setWixDataMock(mock) {
  active = mock;
}

const wixData = {
  query: (...args) => active.query(...args),
  insert: (...args) => active.insert(...args),
  update: (...args) => active.update(...args),
  remove: (...args) => active.remove(...args),
};

export default wixData;

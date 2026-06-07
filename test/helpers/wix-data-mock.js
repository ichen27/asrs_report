function clone(value) {
  return value == null ? value : structuredClone(value);
}

function valueMatches(itemValue, expected) {
  if (Array.isArray(itemValue)) return itemValue.includes(expected);
  return itemValue === expected;
}

class QueryResult {
  constructor(items, totalCount, pageSize, offset) {
    this.items = clone(items);
    this.totalCount = totalCount;
    this._pageSize = pageSize;
    this._offset = offset;
  }

  hasNext() {
    return this._offset + this.items.length < this.totalCount;
  }
}

class Query {
  constructor(db, collection, predicates = [], sort = null, limitValue = 50, skipValue = 0) {
    this.db = db;
    this.collection = collection;
    this.predicates = predicates;
    this.sort = sort;
    this.limitValue = limitValue;
    this.skipValue = skipValue;
  }

  copy(changes) {
    return new Query(this.db, this.collection, this.predicates, this.sort, this.limitValue, this.skipValue, changes);
  }

  withPredicate(predicate) {
    return new Query(
      this.db,
      this.collection,
      [...this.predicates, predicate],
      this.sort,
      this.limitValue,
      this.skipValue
    );
  }

  eq(field, value) {
    return this.withPredicate((item) => valueMatches(item[field], value));
  }

  ne(field, value) {
    return this.withPredicate((item) => !valueMatches(item[field], value));
  }

  contains(field, value) {
    const needle = String(value).toLowerCase();
    return this.withPredicate((item) => String(item[field] || '').toLowerCase().includes(needle));
  }

  startsWith(field, value) {
    const needle = String(value).toLowerCase();
    return this.withPredicate((item) => String(item[field] || '').toLowerCase().startsWith(needle));
  }

  endsWith(field, value) {
    const needle = String(value).toLowerCase();
    return this.withPredicate((item) => String(item[field] || '').toLowerCase().endsWith(needle));
  }

  hasSome(field, values) {
    const expected = Array.isArray(values) ? values : [values];
    return this.withPredicate((item) => {
      const actual = Array.isArray(item[field]) ? item[field] : [item[field]];
      return actual.some((value) => expected.includes(value));
    });
  }

  ge(field, value) {
    return this.withPredicate((item) => item[field] >= value);
  }

  le(field, value) {
    return this.withPredicate((item) => item[field] <= value);
  }

  ascending(field) {
    return new Query(this.db, this.collection, this.predicates, { field, direction: 1 }, this.limitValue, this.skipValue);
  }

  descending(field) {
    return new Query(this.db, this.collection, this.predicates, { field, direction: -1 }, this.limitValue, this.skipValue);
  }

  limit(value) {
    return new Query(this.db, this.collection, this.predicates, this.sort, Number(value), this.skipValue);
  }

  skip(value) {
    return new Query(this.db, this.collection, this.predicates, this.sort, this.limitValue, Number(value));
  }

  or(other) {
    return new Query(
      this.db,
      this.collection,
      [(item) => this.matches(item) || other.matches(item)],
      this.sort,
      this.limitValue,
      this.skipValue
    );
  }

  matches(item) {
    return this.predicates.every((predicate) => predicate(item));
  }

  evaluate() {
    let items = this.db.items(this.collection).filter((item) => this.matches(item));
    if (this.sort) {
      const { field, direction } = this.sort;
      items.sort((a, b) => {
        if (a[field] === b[field]) return 0;
        return a[field] > b[field] ? direction : -direction;
      });
    }
    return items;
  }

  async find() {
    const all = this.evaluate();
    const page = all.slice(this.skipValue, this.skipValue + this.limitValue);
    return new QueryResult(page, all.length, this.limitValue, this.skipValue);
  }

  async count() {
    return this.evaluate().length;
  }
}

export function createWixDataMock(seed = {}) {
  let sequence = 0;
  const store = {};

  function reset(nextSeed = {}) {
    sequence = 0;
    for (const key of Object.keys(store)) delete store[key];
    for (const [collection, items] of Object.entries(nextSeed)) {
      store[collection] = clone(items);
      for (const item of store[collection]) {
        if (!item._id) item._id = `mock-${++sequence}`;
      }
    }
  }

  function collectionItems(collection) {
    if (!store[collection]) store[collection] = [];
    return store[collection];
  }

  const db = {
    query(collection) {
      return new Query(db, collection);
    },

    async insert(collection, item) {
      const inserted = clone(item);
      if (!inserted._id) inserted._id = `mock-${++sequence}`;
      if (collectionItems(collection).some((existing) => existing._id === inserted._id)) {
        const error = new Error(`Duplicate _id: ${inserted._id}`);
        error.code = 'DUPLICATE_ID';
        throw error;
      }
      collectionItems(collection).push(inserted);
      return clone(inserted);
    },

    async update(collection, item) {
      if (!item?._id) throw new Error('Wix update requires _id');
      const items = collectionItems(collection);
      const index = items.findIndex((existing) => existing._id === item._id);
      if (index < 0) throw new Error(`Item not found: ${item._id}`);
      items[index] = clone(item);
      return clone(items[index]);
    },

    async remove(collection, id) {
      const items = collectionItems(collection);
      const index = items.findIndex((item) => item._id === id);
      if (index < 0) throw new Error(`Item not found: ${id}`);
      return clone(items.splice(index, 1)[0]);
    },

    items(collection) {
      return clone(collectionItems(collection));
    },

    reset,
  };

  reset(seed);
  return db;
}

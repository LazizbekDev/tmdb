import NodeCache from "node-cache";
const cache = new NodeCache({ stdTTL: 3600, useClones: false }); // 1 soat

// aggregate() find() kabi tiplarni o'zi aylantirmaydi (masalan, string _id -> ObjectId)
const cloneQuery = (value) => {
  if (Array.isArray(value)) {
    return value.map(cloneQuery);
  }
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cloneQuery(v)]));
  }
  return value;
};

// JSON.stringify RegExp'ni {} qiladi, shuning uchun matnga aylantiramiz
const serializeQuery = (query) =>
  JSON.stringify(query, (key, value) => (value instanceof RegExp ? String(value) : value));

export async function getPaginatedData(model, page = 1, limit = 10, query = {}, sortType = "new") {
  const skip = (page - 1) * limit;
  // Query'ni kesh kaliti sifatida ishlatish uchun JSON string'ga aylantirish
  const queryString = serializeQuery(query);
  const cacheKey = `${model.modelName.toLowerCase()}:page:${page}:query:${queryString}:sort:${sortType}`;

  // Keshdan ma'lumotni tekshirish
  const cached = cache.get(cacheKey);
  if (cached) {
    console.log(`🗃️ Keshdan olingan: ${cacheKey}`);
    return cached;
  }

  // Ma'lumotlarni olish (ro'yxatga faqat _id va name kerak)
  let dataQuery;
  if (sortType === "pop") {
    dataQuery = model.aggregate([
      { $match: model.find().cast(model, cloneQuery(query)) },
      { $project: { name: 1, accessedCount: { $size: { $ifNull: ["$accessedBy", []] } } } },
      { $sort: { accessedCount: -1, _id: -1 } },
      { $skip: skip },
      { $limit: limit }
    ]);
  } else {
    const sortObj = sortType === "old" ? { _id: 1 } : { _id: -1 };
    dataQuery = model
      .find(query)
      .select("name")
      .sort(sortObj)
      .skip(skip)
      .limit(limit)
      .lean();
  }

  const [data, totalCount] = await Promise.all([dataQuery, model.countDocuments(query)]);
  const totalPages = Math.ceil(totalCount / limit);

  const result = { data, totalPages, totalCount };

  // Natijani keshga saqlash
  cache.set(cacheKey, result);
  // console.log(`🗃️ Keshga saqlandi: ${cacheKey}`);

  return result;
}
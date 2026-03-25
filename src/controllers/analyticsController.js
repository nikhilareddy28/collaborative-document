const { getDb } = require("../db/mongo");

async function getMostEdited(req, res, next) {
  try {
    const db = getDb();
    const collection = db.collection("documents");

    const results = await collection
      .aggregate([
        {
          $project: {
            slug: 1,
            title: 1,
            editCount: { $size: "$revision_history" }
          }
        },
        { $sort: { editCount: -1, slug: 1 } },
        { $limit: 10 }
      ])
      .toArray();

    return res.status(200).json(results);
  } catch (error) {
    return next(error);
  }
}

async function getTagCooccurrence(req, res, next) {
  try {
    const db = getDb();
    const collection = db.collection("documents");

    const results = await collection
      .aggregate([
        {
          $project: {
            tags: {
              $setUnion: [
                {
                  $ifNull: ["$tags", []]
                },
                []
              ]
            }
          }
        },
        {
          $project: {
            tags: {
              $filter: {
                input: "$tags",
                as: "tag",
                cond: { $and: [{ $ne: ["$$tag", null] }, { $ne: ["$$tag", ""] }] }
              }
            }
          }
        },
        {
          $match: {
            $expr: { $gte: [{ $size: "$tags" }, 2] }
          }
        },
        {
          $project: {
            tagsA: "$tags",
            tagsB: "$tags"
          }
        },
        {
          $unwind: {
            path: "$tagsA",
            includeArrayIndex: "idxA"
          }
        },
        {
          $unwind: {
            path: "$tagsB",
            includeArrayIndex: "idxB"
          }
        },
        {
          $match: {
            $expr: { $lt: ["$idxA", "$idxB"] }
          }
        },
        {
          $project: {
            pair: ["$tagsA", "$tagsB"]
          }
        },
        {
          $group: {
            _id: "$pair",
            count: { $sum: 1 }
          }
        },
        {
          $project: {
            _id: 0,
            tags: "$_id",
            count: 1
          }
        },
        { $sort: { count: -1, tags: 1 } },
        { $limit: 100 }
      ])
      .toArray();

    return res.status(200).json(results);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getMostEdited,
  getTagCooccurrence
};
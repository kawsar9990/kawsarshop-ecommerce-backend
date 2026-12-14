const Product = require('../models/Product');
const redis = require("../config/redis");

const CACHE_TTL_SECONDS = 7 * 60 * 60;

function buildProductsCacheKey(query) {
  const normalized = {
    category: query.category ? String(query.category).trim() : "",
    isHomePage: query.isHomePage === "true" ? "true" : "",
    isHomeTab: query.isHomeTab === "true" ? "true" : "",
    isFeatured: query.isFeatured !== undefined ? String(query.isFeatured) : "",
    isLatest: query.isLatest === "true" ? "true" : "",
    isAllProduct: query.isAllProduct === "true" ? "true" : "",
    limit: query.limit ? String(Number(query.limit) || "") : "",
  };

  return `kawsarshop:products:${JSON.stringify(normalized)}`;
}


const getProducts = async (req, res) => {
    try{
    const {category, isHomePage, isHomeTab, isFeatured, isLatest, isAllProduct, limit} = req.query;
    
    const cacheKey = buildProductsCacheKey(req.query);
    
    if (redis) {
      try {
        const cachedProducts = await redis.get(cacheKey);
        if (cachedProducts) {
          res.setHeader("X-Cache", "HIT");
          return res.status(200).json(cachedProducts);
        }
      } catch (redisErr) {
        console.error("Redis GET error (fallback to MongoDB):", redisErr.message);
      }
    }
    
    let filter = {};
    
    if(category){
    filter.$or = [
        { category: category },
        { subCategory: category }
    ]
    }

    if(isHomePage === 'true'){
        filter.isHomePage = true;
    }
     if(isHomeTab === 'true'){
        filter.isHomeTab = true;
    }
    if(isFeatured !== undefined){
        filter.isFeatured = (isFeatured === 'true');
    }
      if(isLatest === 'true'){
        filter.isLatest = true;
    }
     if(isAllProduct === 'true'){
        filter.isAllProduct = true;
    }

    let queryBuilder = Product.find(filter).sort({ createdAt: -1 });

    const parsedLimit = Number(limit);
    if (parsedLimit > 0) {
      queryBuilder = queryBuilder.limit(parsedLimit);
    }

    const products = await queryBuilder.lean();

    if (redis) {
      try {
        await redis.set(cacheKey, products, { ex: CACHE_TTL_SECONDS });
      } catch (redisSetErr) {
        console.error("Redis SET error:", redisSetErr.message);
      }
    }

    res.setHeader("X-Cache", "MISS");
    return res.status(200).json(products);
}
    catch (error) {
    return res
      .status(500)
      .json({ message: "Sorry No Data Match", error: error.message });
  }
}

module.exports = {getProducts};

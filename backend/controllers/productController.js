import Product from '../models/productModel.js';
import { deleteFile } from '../utils/file.js';

// @desc     Fetch All Products
// @method   GET
// @endpoint /api/v1/products?limit=2&skip=0
// @access   Public
const getProducts = async (req, res, next) => {
  try {
    const total = await Product.countDocuments();
    const maxLimit = Number(process.env.PAGINATION_MAX_LIMIT) || 12;
    const maxSkip = total === 0 ? 0 : total - 1;
    const limit = Number(req.query.limit) || maxLimit;
    const skip = Number(req.query.skip) || 0;
    const search = req.query.search || '';

    const products = await Product.find({
      name: { $regex: search, $options: 'i' }
    })
      .limit(limit > maxLimit ? maxLimit : limit)
      .skip(skip > maxSkip ? maxSkip : skip < 0 ? 0 : skip);

    if (!products || products.length === 0) {
      res.statusCode = 404;
      throw new Error('Products not found!');
    }

    res.status(200).json({
      products,
      total,
      maxLimit,
      maxSkip
    });
  } catch (error) {
    next(error);
  }
};

// @desc     Fetch top products
// @method   GET
// @endpoint /api/v1/products/top
// @access   Public
const getTopProducts = async (req, res, next) => {
  try {
    const products = await Product.find({}).sort({ rating: -1 }).limit(3);

    if (!products) {
      res.statusCode = 404;
      throw new Error('Product not found!');
    }

    res.status(200).json(products);
  } catch (error) {
    next(error);
  }
};

// @desc     Fetch Single Product
// @method   GET
// @endpoint /api/v1/products/:id
// @access   Public
const getProduct = async (req, res, next) => {
  try {
    const { id: productId } = req.params;
    const product = await Product.findById(productId);

    if (!product) {
      res.statusCode = 404;
      throw new Error('Product not found!');
    }

    res.status(200).json(product);
  } catch (error) {
    next(error);
  }
};

// @desc     Create product
// @method   POST
// @endpoint /api/v1/products
// @access   Private/Admin
const createProduct = async (req, res, next) => {
  try {
    const { name, image, description, brand, category, price, countInStock } =
      req.body;
    console.log(req.file);
    const product = new Product({
      user: req.user._id,
      name,
      image,
      description,
      brand,
      category,
      price,
      countInStock
    });
    const createdProduct = await product.save();

    res.status(200).json({ message: 'Product created', createdProduct });
  } catch (error) {
    next(error);
  }
};

// @desc     Update product
// @method   PUT
// @endpoint /api/v1/products/:id
// @access   Private/Admin
const updateProduct = async (req, res, next) => {
  try {
    const { name, image, description, brand, category, price, countInStock } =
      req.body;

    const product = await Product.findById(req.params.id);

    if (!product) {
      res.statusCode = 404;
      throw new Error('Product not found!');
    }

    // Save the current image path before updating
    const previousImage = product.image;

    product.name = name || product.name;
    product.image = image || product.image;
    product.description = description || product.description;
    product.brand = brand || product.brand;
    product.category = category || product.category;
    product.price = price || product.price;
    product.countInStock = countInStock || product.countInStock;

    const updatedProduct = await product.save();

    // Delete the previous image if it exists and if it's different from the new image
    if (previousImage && previousImage !== updatedProduct.image) {
      deleteFile(previousImage);
    }

    res.status(200).json({ message: 'Product updated', updatedProduct });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete product
// @method   DELETE
// @endpoint /api/v1/products/:id
// @access   Admin
const deleteProduct = async (req, res, next) => {
  try {
    const { id: productId } = req.params;
    const product = await Product.findById(productId);

    if (!product) {
      res.statusCode = 404;
      throw new Error('Product not found!');
    }
    await Product.deleteOne({ _id: product._id });
    deleteFile(product.image); // Remove upload file

    res.status(200).json({ message: 'Product deleted' });
  } catch (error) {
    next(error);
  }
};

// @desc    Create product review
// @method   POST
// @endpoint /api/v1/products/reviews/:id
// @access   Admin
const createProductReview = async (req, res, next) => {
  try {
    const { id: productId } = req.params;
    const { rating, comment } = req.body;

    const product = await Product.findById(productId);

    if (!product) {
      res.statusCode = 404;
      throw new Error('Product not found!');
    }

    const alreadyReviewed = product.reviews.find(
      review => review.user._id.toString() === req.user._id.toString()
    );

    if (alreadyReviewed) {
      res.statusCode = 400;
      throw new Error('Product already reviewed');
    }

    const review = {
      user: req.user,
      name: req.user.name,
      rating: Number(rating),
      comment
    };

    product.reviews = [...product.reviews, review];

    product.rating =
      product.reviews.reduce((acc, review) => acc + review.rating, 0) /
      product.reviews.length;
    product.numReviews = product.reviews.length;

    await product.save();

    res.status(201).json({ message: 'Review added' });
  } catch (error) {
    next(error);
  }
};

// @desc     Get recommended products (similar laptops)
// @method   GET
// @endpoint /api/v1/products/:id/recommendations
// @access   Public
const getRecommendedProducts = async (req, res, next) => {
  try {
    const { id: productId } = req.params;
    const currentProduct = await Product.findById(productId);

    if (!currentProduct) {
      res.statusCode = 404;
      throw new Error('Product not found!');
    }

    const minPrice = currentProduct.price * 0.8;
    const maxPrice = currentProduct.price * 1.2;

    // Use-case checking functions
    const isGaming = text => /gaming|rtx|gtx|nvidia|geforce|radeon|144hz|165hz/i.test(text);
    const isPro = text => /business|pro|latitude|thinkpad|elitebook|workstation|xps|expertbook/i.test(text);

    const currentText = `${currentProduct.name} ${currentProduct.description}`;

    // Extract RAM Size
    const getRAM = text => {
      const match = text.match(/(\d+)\s*gb/i);
      return match ? parseInt(match[1]) : null;
    };
    const currentRAM = getRAM(currentText);

    // Extract Processor Tier
    const getProcessor = text => {
      if (/i3/i.test(text)) return 'i3';
      if (/i5/i.test(text)) return 'i5';
      if (/i7/i.test(text)) return 'i7';
      if (/i9/i.test(text)) return 'i9';
      if (/ryzen 5/i.test(text)) return 'r5';
      if (/ryzen 7/i.test(text)) return 'r7';
      if (/ryzen 9/i.test(text)) return 'r9';
      if (/m3/i.test(text)) return 'm3';
      return null;
    };
    const currentProc = getProcessor(currentText);

    // Query candidate products: same brand, similar price, or category
    let candidates = await Product.find({
      _id: { $ne: currentProduct._id },
      $or: [
        { brand: currentProduct.brand },
        { price: { $gte: minPrice, $lte: maxPrice } }
      ]
    });

    // Fallback: If candidates are too few, fetch more highest-rated products to fill
    if (candidates.length < 6) {
      const additional = await Product.find({
        _id: { $ne: currentProduct._id, $nin: candidates.map(c => c._id) }
      }).limit(6 - candidates.length);
      candidates = candidates.concat(additional);
    }

    // Score candidates
    const scored = candidates.map(candidate => {
      let score = 0;

      // 1. Same Brand (+3 points)
      if (candidate.brand.toLowerCase() === currentProduct.brand.toLowerCase()) {
        score += 3;
      }

      // 2. Similar Price Range (+2 points for +/-20%, +1 for +/-40%)
      const priceDiff = Math.abs(candidate.price - currentProduct.price);
      if (priceDiff <= currentProduct.price * 0.2) {
        score += 2;
      } else if (priceDiff <= currentProduct.price * 0.4) {
        score += 1;
      }

      // 3. Same Category (+1 point)
      if (candidate.category.toLowerCase() === currentProduct.category.toLowerCase()) {
        score += 1;
      }

      const candidateText = `${candidate.name} ${candidate.description}`;

      // 4. Same use-case category (gaming/professional) (+2 points)
      if (isGaming(currentText) === isGaming(candidateText)) {
        score += 2;
      }
      if (isPro(currentText) === isPro(candidateText)) {
        score += 2;
      }

      // 5. Specs: Overlapping RAM (+2 points)
      const candidateRAM = getRAM(candidateText);
      if (currentRAM && candidateRAM && currentRAM === candidateRAM) {
        score += 2;
      }

      // 6. Specs: Overlapping processor tier (+2 points)
      const candidateProc = getProcessor(candidateText);
      if (currentProc && candidateProc && currentProc === candidateProc) {
        score += 2;
      }

      return { product: candidate, score };
    });

    // Sort by score descending and take top 4-6
    scored.sort((a, b) => b.score - a.score);
    const recommendations = scored.slice(0, 6).map(item => item.product);

    res.status(200).json(recommendations);
  } catch (error) {
    next(error);
  }
};

export {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  createProductReview,
  getTopProducts,
  getRecommendedProducts
};

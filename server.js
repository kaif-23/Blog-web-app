require('dotenv').config(); // Load environment variables from .env file

const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');

const Blog = require('./models/blog'); // Blog model
const userRoute = require('./routes/user'); // User routes
const blogRoute = require('./routes/blog'); // Blog routes
const { checkForAuthenticationCookie } = require('./middlewares/authentication'); // Auth middleware

const app = express();
const PORT = process.env.PORT || 8000; // Use environment variable or default to 8000
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/blogPage'; // Use environment variable

// Connect to MongoDB
mongoose.connect(MONGODB_URI)
    .then(() => {
        console.log("MongoDB connected successfully!");
    })
    .catch((err) => {
        console.error("MongoDB connection error:", err.message);
        // Exit process if DB connection fails
        process.exit(1);
    });

// EJS setup
app.set('view engine', 'ejs');
app.set('views', path.resolve('./views'));

// Middleware
app.use(express.urlencoded({ extended: false })); // Parse URL-encoded bodies (for form data)
app.use(cookieParser()); // Parse cookies
app.use(express.static(path.resolve('./public'))); // Serve static files from 'public' directory
app.use(checkForAuthenticationCookie('token')); // Custom authentication middleware

// Routes
app.get('/', async (req, res) => {
    try {
        // Find all blogs, populate the 'createdBy' field, and sort them by creation date (newest first)
        const allBlogs = await Blog.find({}).populate('createdBy').sort({ createdAt: -1 }); // <--- FIXED: Added .populate('createdBy')
        console.log("[Server.js] Fetched blogs for homepage:", allBlogs.map(blog => ({ title: blog.title, createdBy: blog.createdBy ? blog.createdBy.fullName : 'N/A' })));

        res.render('home', {
            user: req.user, // Ensure user is passed here
            blogs: allBlogs, // Pass all blog posts to the homepage
        });
    } catch (error) {
        console.error("Error fetching blogs for homepage:", error);
        // Ensure user is passed to the error page too, in case nav is included
        res.status(500).render('error', { message: 'Failed to load blogs.', user: req.user });
    }
});

app.use("/user", userRoute); // Mount user routes
app.use("/blog", blogRoute); // Mount blog routes

// Global Error Handling Middleware
// This should be the last middleware added.
app.use((err, req, res, next) => {
    console.error(err.stack); // Log the error stack for debugging
    // Ensure user is passed to the error page, in case nav is included
    res.status(500).render('error', { message: 'Something broke!', user: req.user });
});

// Start the server
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});

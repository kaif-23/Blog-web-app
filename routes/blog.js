const { Router } = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs'); // Import the file system module

const Blog = require('../models/blog');
const Comment = require('../models/comment');

const router = Router();

// Define the upload directory path
const uploadDir = path.resolve('./public/uploads');

// Configure Multer for file storage
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Check if the upload directory exists, if not, create it
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    },
});

const upload = multer({ storage: storage });

// Route to render the add new blog form
router.get('/add-new', (req, res) => {
    // Ensure user is logged in to access this page
    if (!req.user) {
        return res.status(401).redirect('/user/signin?message=Please log in to create a blog.');
    }
    return res.render("addBlog", {
        user: req.user,
        error: null, // Initialize error to null for new form
    });
});

// Route to display a single blog post and its comments
router.get('/:id', async (req, res) => {
    try {
        const blog = await Blog.findById(req.params.id).populate('createdBy');
        const comments = await Comment.find({ blogId: req.params.id }).populate('createdBy');

        if (!blog) {
            return res.status(404).render('error', { message: 'Blog not found.', user: req.user, title: 'Not Found' });
        }

        return res.render("blog", {
            user: req.user,
            blog,
            comments,
            title: blog.title, // Pass title for dynamic page title
        });
    } catch (error) {
        console.error("Error fetching blog or comments:", error);
        return res.status(500).render('error', { message: 'Something went wrong while fetching the blog.', user: req.user, title: 'Error' });
    }
});

// Route to handle posting new comments
router.post("/comment/:blogId", async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).redirect(`/user/signin?message=Please log in to comment on blogs.&redirect=${req.originalUrl}`);
        }
        await Comment.create({
            content: req.body.content,
            blogId: req.params.blogId,
            createdBy: req.user._id,
        });
        return res.redirect(`/blog/${req.params.blogId}`);
    } catch (error) {
        console.error("Error adding comment:", error);
        // On comment error, redirect back to blog with an error message
        return res.redirect(`/blog/${req.params.blogId}?commentError=Failed to add comment.`);
    }
});

// Route to handle creating a new blog post
router.post('/', upload.single('coverImage'), async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).redirect('/user/signin?message=Please log in to create a blog.');
        }

        const { title, body } = req.body;
        if (!title || !body) {
            return res.status(400).render('addBlog', {
                user: req.user,
                error: 'Title and content are required.',
                title,
                body
            });
        }

        if (!req.file) {
            return res.status(400).render('addBlog', {
                user: req.user,
                error: 'Cover image is required.',
                title,
                body
            });
        }

        const blog = await Blog.create({
            body,
            title,
            createdBy: req.user._id,
            coverImageURL: `/uploads/${req.file.filename}`,
        });
        return res.redirect(`/blog/${blog._id}`);
    } catch (error) {
        console.error("Error creating new blog:", error);
        if (error.name === 'ValidationError') {
            return res.status(400).render('addBlog', {
                user: req.user,
                error: error.message,
                title: req.body.title,
                body: req.body.body
            });
        }
        return res.status(500).render('error', { message: 'Failed to create blog due to an unexpected error.', user: req.user, title: 'Error' });
    }
});

// Route to render the edit blog form
router.get('/edit/:id', async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).redirect(`/user/signin?message=Please log in to edit blogs.&redirect=${req.originalUrl}`);
        }

        const blog = await Blog.findById(req.params.id);

        if (!blog) {
            return res.status(404).render('error', { message: 'Blog not found for editing.', user: req.user, title: 'Not Found' });
        }

        // Authorization Check: Only the author can edit
        if (blog.createdBy.toString() !== req.user._id.toString()) {
            return res.status(403).render('error', { message: 'Unauthorized: You can only edit your own blogs.', user: req.user, title: 'Unauthorized' });
        }

        return res.render('editBlog', {
            user: req.user,
            blog,
            error: null, // Initialize error to null for new form
            title: `Edit: ${blog.title}`, // Dynamic title
        });

    } catch (error) {
        console.error("Error rendering edit blog form:", error);
        return res.status(500).render('error', { message: 'Failed to load blog for editing.', user: req.user, title: 'Error' });
    }
});

// Route to handle updating a blog post
router.post('/edit/:id', upload.single('coverImage'), async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).redirect(`/user/signin?message=Please log in to update blogs.&redirect=${req.originalUrl}`);
        }

        const blogId = req.params.id;
        const { title, body } = req.body;

        const existingBlog = await Blog.findById(blogId);
        if (!existingBlog) {
            return res.status(404).render('error', { message: 'Blog not found for updating.', user: req.user, title: 'Not Found' });
        }

        // Authorization Check: Only the author can update
        if (existingBlog.createdBy.toString() !== req.user._id.toString()) {
            return res.status(403).render('error', { message: 'Unauthorized: You can only update your own blogs.', user: req.user, title: 'Unauthorized' });
        }

        const updateData = { title, body };

        // If a new cover image is uploaded, update its URL
        if (req.file) {
            updateData.coverImageURL = `/uploads/${req.file.filename}`;
            // Optional: Delete old cover image from file system to save space
            if (existingBlog.coverImageURL && existingBlog.coverImageURL.startsWith('/uploads/')) {
                const oldImagePath = path.resolve('./public', existingBlog.coverImageURL);
                fs.unlink(oldImagePath, (err) => {
                    if (err) console.error("Error deleting old image:", err);
                    else console.log("Old image deleted:", oldImagePath);
                });
            }
        }

        // Update the blog post
        await Blog.findByIdAndUpdate(blogId, { $set: updateData }, { new: true, runValidators: true }); // `new: true` returns updated doc, `runValidators: true` applies schema validators

        return res.redirect(`/blog/${blogId}`); // Redirect back to the updated blog page

    } catch (error) {
        console.error("Error updating blog:", error);
        // Handle validation errors from Mongoose
        if (error.name === 'ValidationError') {
            const blog = await Blog.findById(req.params.id); // Re-fetch blog to pre-populate form
            return res.status(400).render('editBlog', {
                user: req.user,
                blog, // Pass existing blog data
                error: error.message, // Pass validation error
                title: `Edit: ${blog ? blog.title : 'Blog'}`,
            });
        }
        return res.status(500).render('error', { message: 'Failed to update blog due to an unexpected error.', user: req.user, title: 'Error' });
    }
});

// Route to handle deleting a blog post
router.post('/delete/:id', async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).redirect('/user/signin?message=Please log in to delete blogs.');
        }

        const blogId = req.params.id;
        const blogToDelete = await Blog.findById(blogId);

        if (!blogToDelete) {
            return res.status(404).render('error', { message: 'Blog not found for deletion.', user: req.user, title: 'Not Found' });
        }

        // Authorization Check: Only the author can delete
        if (blogToDelete.createdBy.toString() !== req.user._id.toString()) {
            return res.status(403).render('error', { message: 'Unauthorized: You can only delete your own blogs.', user: req.user, title: 'Unauthorized' });
        }

        // Optional: Delete associated cover image from file system
        if (blogToDelete.coverImageURL && blogToDelete.coverImageURL.startsWith('/uploads/')) {
            const imagePath = path.resolve('./public', blogToDelete.coverImageURL);
            fs.unlink(imagePath, (err) => {
                if (err) console.error("Error deleting image file:", err);
                else console.log("Image file deleted:", imagePath);
            });
        }

        // Delete associated comments
        await Comment.deleteMany({ blogId: blogId });

        // Delete the blog post from the database
        await Blog.findByIdAndDelete(blogId);

        return res.redirect('/'); // Redirect to homepage after successful deletion

    } catch (error) {
        console.error("Error deleting blog:", error);
        return res.status(500).render('error', { message: 'Failed to delete blog due to an unexpected error.', user: req.user, title: 'Error' });
    }
});

module.exports = router;

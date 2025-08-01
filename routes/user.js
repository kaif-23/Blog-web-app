const { Router } = require('express');
const User = require('../models/user');

const router = Router();

router.get('/signup', (req, res) => {
    return res.render("signup", { user: req.user });
});

router.get('/signin', (req, res) => {
    return res.render("signin", { user: req.user });
});

router.post('/signup', async (req, res) => {
    try {
        const { fullName, email, password } = req.body;
        await User.create({
            fullName,
            email,
            password,
        });
        return res.redirect("/");
    } catch (error) {
        console.error("Error during signup:", error);
        if (error.code === 11000) {
            return res.render("signup", {
                error: "Email already registered. Please use a different email or sign in.",
                fullName: req.body.fullName,
                email: req.body.email,
                user: req.user
            });
        }
        return res.render("signup", {
            error: "An error occurred during registration. Please try again.",
            fullName: req.body.fullName,
            email: req.body.email,
            user: req.user
        });
    }
});

router.post('/signin', async (req, res) => {
    try {
        const { email, password } = req.body;
        const token = await User.matchPasswordAndGenerateToken(email, password);

        return res.cookie("token", token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            maxAge: 7 * 24 * 60 * 60 * 1000
        }).redirect("/");
    } catch (error) {
        console.error("Error during signin:", error);
        return res.render("signin", {
            error: error.message || "Incorrect email or password",
            email: req.body.email,
            user: req.user
        });
    }
}
);

router.get('/logout', (req, res) => {
    res.clearCookie("token").redirect("/");
});

module.exports = router;

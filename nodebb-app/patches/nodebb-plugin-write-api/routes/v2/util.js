'use strict';

var apiMiddleware = require('./middleware');
var errorHandler = require('../../lib/errorHandler');

var uploadController = require.main.require('./src/controllers/uploads');
var meta = require.main.require('./src/meta');
var privileges = require.main.require('./src/privileges');
var helpers = require.main.require('./src/controllers/helpers');

module.exports = function (/* middleware */) {
	var app = require('express').Router();

	// Use NodeBB v4's multer middleware instead of connect-multiparty
	var upload = require.main.require('./src/middleware/multer');

	app.route('/upload').post(apiMiddleware.requireUser, upload.array('files'), async function (req, res, next) {
		const ok = await privileges.global.can('upload:post:file', req.user.uid) || parseInt(meta.config.allowFileUploads, 10) === 1;
		if (!ok) {
			return next(new Error('[[error:uploads-are-disabled]]'));
		}

		// Normalize multer file objects to match what uploadController expects
		const normalizedFiles = req.files.map(f => ({
			...f,
			name: f.originalname,
			type: f.mimetype,
		}));

		try {
			const images = [];
			for (const uploadedFile of normalizedFiles) {
				const result = await uploadController.uploadFile(req.user.uid, uploadedFile);
				images.push(result);
			}
			helpers.formatApiResponse(200, res, { images: images });
		} catch (err) {
			helpers.formatApiResponse(500, res, err);
		}
	});

	app.route('/maintenance')
		.post(apiMiddleware.requireUser, apiMiddleware.requireAdmin, function (req, res) {
			meta.configs.set('maintenanceMode', 1, function (err) {
				return errorHandler.handle(err, res);
			});
		})
		.delete(apiMiddleware.requireUser, apiMiddleware.requireAdmin, function (req, res) {
			meta.configs.set('maintenanceMode', 0, function (err) {
				return errorHandler.handle(err, res);
			});
		});

	return app;
};

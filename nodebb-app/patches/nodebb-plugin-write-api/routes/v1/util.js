'use strict';
/* globals module, require */

var apiMiddleware = require('./middleware');

var uploadController = require.main.require('./src/controllers/uploads');
var meta = require.main.require('./src/meta');
var helpers = require.main.require('./src/controllers/helpers');

module.exports = function(/*middleware*/) {
  var app = require('express').Router();
  var upload = require.main.require('./src/middleware/multer');

  app.route('/upload').post(apiMiddleware.requireUser, upload.array('files'), async function(req, res, next) {
    if (parseInt(meta.config.allowFileUploads, 10) !== 1) {
      return next(new Error('[[error:uploads-are-disabled]]'));
    }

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

  return app;
};

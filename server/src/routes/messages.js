'use strict';
const express=require('express');
const {asyncHandler,ApiError}=require('../utils');
const inbox=require('../messages');

function createRouter(db){
  const router=express.Router();
  router.use((req,res,next)=>{
    res.set('Cache-Control','private, no-store');
    if(!req.user?.id)return next(new ApiError(401,'请登录'));
    if(req.method==='HEAD'&&req.path==='/events')return res.sendStatus(405);
    next();
  });
  const data=fn=>asyncHandler(async(req,res)=>res.json({success:true,data:await fn(req)}));
  router.get('/events',data(req=>inbox.events(req,()=>inbox.summary(db,req.user))));
  router.get('/',data(req=>inbox.list(db,req.user,req.query)));
  router.post('/read',data(req=>inbox.mark(db,req.user,req.body||{})));
  return router;
}
module.exports={createRouter};

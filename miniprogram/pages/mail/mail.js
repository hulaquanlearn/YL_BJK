const api=require('../../services/api.js');
const auth=require('../../services/auth.js');
function initial(){
  return {status:null,email:'',hasDomain:false,code:'',error:'',notice:'',editing:false,makePrimary:false,busy:false,seconds:0};
}
Page({
  data:initial(),
  onShow(){
    if(!auth.requireLogin())return;
    if(this.session!==auth.getToken()||!auth.canRepair(undefined,true)){
      this.onUnload();this.setData(initial());
      if(!auth.canRepair(undefined,true)){this.setData({error:'当前账号无权绑定工单邮箱'});return;}
      this.session=auth.getToken();
      this.reload();
    }
  },
  onUnload(){clearInterval(this.timer);this.session='';},
  reload(){return this.run(()=>api.myMail(),status=>this.setData({status}));},
  async run(action,done){
    const session=this.session;
    if(this.data.busy||!session||auth.getToken()!==session)return;
    this.setData({busy:true,error:'',notice:''});
    try{
      const res=await action();
      if(this.session===session&&auth.getToken()===session)done(res.data);
    }catch(e){
      if(this.session===session&&auth.getToken()===session&&!e.staleSession)this.setData({error:e.message||'操作失败，请重新尝试'});
    }finally{if(this.session===session)this.setData({busy:false});}
  },
  openForm(){this.setData({editing:true,makePrimary:!this.data.status.hasPrimary,error:'',notice:''});},
  cancel(){this.setData({editing:false,email:'',hasDomain:false,code:'',notice:'',error:''});},
  emailInput(e){
    const email=e.detail.value.trim();
    this.setData({email,hasDomain:email.includes('@'),code:'',notice:'',error:''});
  },
  qqAddress(){
    const value=this.data.email.trim().toLowerCase();
    const email=value.includes('@')?value:value+'@qq.com';
    if(!/^[a-z0-9][\w.+-]{0,63}@qq\.com$/.test(email)||email.includes('..')||email.includes('.@')){
      this.setData({error:value?'请检查邮箱名，仅支持 @qq.com 邮箱':'请输入 QQ 号或邮箱名'});
      return '';
    }
    return email;
  },
  codeInput(e){this.setData({code:e.detail.value.trim()});},
  toggle(e){this.setData({makePrimary:e.detail.value});},
  issue(){
    if(this.data.seconds>0)return;
    const email=this.qqAddress();
    if(!email)return;
    return this.run(()=>api.sendMailCode(email),data=>{
      const end=Date.now()+data.retryAfter*1000;
      this.setData({notice:'验证码已发送，5 分钟内有效。未收到请检查垃圾箱。',code:'',seconds:data.retryAfter});
      clearInterval(this.timer);
      this.timer=setInterval(()=>{
        const seconds=Math.max(0,Math.ceil((end-Date.now())/1000));
        this.setData({seconds});if(!seconds)clearInterval(this.timer);
      },1000);
    });
  },
  bind(){
    const {code,makePrimary}=this.data;
    const email=this.qqAddress();
    if(!email||!/^\d{6}$/.test(code))return;
    return this.run(()=>api.bindMyMail({email,code,makePrimary}),status=>{
      this.cancel();this.setData({status,notice:status.primary?'绑定成功，已启用工单邮件提醒':'邮箱已绑定'});
    });
  },
  remove(){
    const session=this.session;
    wx.showModal({title:'解除邮箱绑定',content:'该邮箱将不再接收新工单邮件。如果它是首选，备用渠道将成为首选。',confirmText:'解绑',success:res=>{
      if(res.confirm&&this.session===session)this.run(()=>api.unbindMyMail(),status=>{
        this.cancel();this.setData({status,notice:'邮箱已解绑'});
      });
    }});
  }
});

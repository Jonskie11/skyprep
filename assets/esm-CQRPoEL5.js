var yt=Object.defineProperty,wt=Object.defineProperties,bt=Object.getOwnPropertyDescriptors,se=Object.getOwnPropertySymbols,Je=Object.prototype.hasOwnProperty,Ye=Object.prototype.propertyIsEnumerable,ye=(t,e)=>(e=Symbol[t])?e:Symbol.for("Symbol."+t),vt=Math.pow,we=(t,e,r)=>e in t?yt(t,e,{enumerable:!0,configurable:!0,writable:!0,value:r}):t[e]=r,N=(t,e)=>{for(var r in e||(e={}))Je.call(e,r)&&we(t,r,e[r]);if(se)for(var r of se(e))Ye.call(e,r)&&we(t,r,e[r]);return t},q=(t,e)=>wt(t,bt(e)),Ae=(t,e)=>{var r={};for(var n in t)Je.call(t,n)&&e.indexOf(n)<0&&(r[n]=t[n]);if(t!=null&&se)for(var n of se(t))e.indexOf(n)<0&&Ye.call(t,n)&&(r[n]=t[n]);return r},m=(t,e,r)=>we(t,typeof e!="symbol"?e+"":e,r),d=(t,e,r)=>new Promise((n,s)=>{var a=c=>{try{o(r.next(c))}catch(i){s(i)}},l=c=>{try{o(r.throw(c))}catch(i){s(i)}},o=c=>c.done?n(c.value):Promise.resolve(c.value).then(a,l);o((r=r.apply(t,e)).next())}),J=function(t,e){this[0]=t,this[1]=e},Me=(t,e,r)=>{var n=(l,o,c,i)=>{try{var f=r[l](o),g=(o=f.value)instanceof J,y=f.done;Promise.resolve(g?o[0]:o).then(h=>g?n(l==="return"?l:"next",o[1]?{done:h.done,value:h.value}:h,c,i):c({value:h,done:y})).catch(h=>n("throw",h,c,i))}catch(h){i(h)}},s=l=>a[l]=o=>new Promise((c,i)=>n(l,o,c,i)),a={};return r=r.apply(t,e),a[ye("asyncIterator")]=()=>a,s("next"),s("throw"),s("return"),a},Ve=(t,e,r)=>(e=t[ye("asyncIterator")])?e.call(t):(t=t[ye("iterator")](),e={},r=(n,s)=>(s=t[n])&&(e[n]=a=>new Promise((l,o,c)=>(a=s.call(t,a),c=a.done,Promise.resolve(a.value).then(i=>l({value:i,done:c}),o)))),r("next"),r("return"),e),Ke={maxFileSize:4*1024*1024*1024-1,shardSize:2*1024*1024*1024},Qe=1179993927,Xe="general.alignment",kt="split.no",Ze="split.count",Mt="split.tensors.count",Nt={0:1,1:1,2:2,3:2,4:4,5:4,6:4,7:1,10:8,11:8,12:8},et=class extends Error{},At=class{constructor(t){this.bytes=t,m(this,"pos",0),m(this,"view"),this.view=new DataView(t.buffer,t.byteOffset,t.byteLength)}need(t){if(this.pos+t>this.bytes.byteLength)throw new et}u32(){this.need(4);const t=this.view.getUint32(this.pos,!0);return this.pos+=4,t}u16(){this.need(2);const t=this.view.getUint16(this.pos,!0);return this.pos+=2,t}u64(){this.need(8);const t=Number(this.view.getBigUint64(this.pos,!0));return this.pos+=8,t}skip(t){this.need(t),this.pos+=t}str(){const t=this.u64();this.need(t);const e=new TextDecoder().decode(this.bytes.subarray(this.pos,this.pos+t));return this.pos+=t,e}skipValue(t){if(t===8)this.skip(this.u64());else if(t===9){const e=this.u32(),r=this.u64();if(e===8||e===9)for(let n=0;n<r;n++)this.skipValue(e);else this.skip(r*this.typeSize(e))}else this.skip(this.typeSize(t))}slice(t){return this.bytes.slice(t,this.pos)}typeSize(t){const e=Nt[t];if(e===void 0)throw new Error(`Unknown GGUF type ${t}`);return e}},St=t=>{const e=new At(t);if(e.u32()!==Qe)throw new Error("Not a GGUF file");const r=e.u32();if(r<2)throw new Error(`Unsupported GGUF version ${r}`);const n=e.u64(),s=e.u64(),a=[];let l=32,o=0,c="",i="";for(let y=0;y<s;y++){const h=e.pos,u=e.str(),A=e.u32();u===Xe&&A===4?l=e.u32():u===Ze&&A===2?o=e.u16():u==="general.architecture"&&A===8?c=e.str():u==="general.type"&&A===8?i=e.str():e.skipValue(A),a.push({key:u,raw:e.slice(h)})}const f=[];for(let y=0;y<n;y++){const h=e.pos,u=e.str(),A=e.u32();e.skip(A*8+4);const k=e.slice(h);f.push({name:u,raw:k,offset:e.u64()})}const g=Math.ceil(e.pos/l)*l;return{version:r,splitCount:o,arch:c,type:i,kvs:a,tensors:f,alignment:l,dataStart:g}},tt=t=>d(void 0,null,function*(){let e=8388608;for(;;){e=Math.min(e,t.size);const r=new Uint8Array(yield t.slice(0,e).arrayBuffer());try{return St(r)}catch(n){if(!(n instanceof et)||e===t.size)throw n;e*=4}}}),Et=t=>d(void 0,null,function*(){const e=yield tt(t);return{arch:e.arch,type:e.type,splitCount:e.splitCount,tensorNames:e.tensors.map(r=>r.name)}}),Rt=class{constructor(){m(this,"parts",[]),m(this,"length",0)}bytes(t){this.parts.push(t),this.length+=t.byteLength}num(t,e,r){const n=new Uint8Array(e);r(new DataView(n.buffer)),this.bytes(n)}u16(t){this.num(t,2,e=>e.setUint16(0,t,!0))}u32(t){this.num(t,4,e=>e.setUint32(0,t,!0))}i32(t){this.num(t,4,e=>e.setInt32(0,t,!0))}u64(t){this.num(t,8,e=>e.setBigUint64(0,BigInt(t),!0))}str(t){const e=new TextEncoder().encode(t);this.u64(e.byteLength),this.bytes(e)}finish(t){const e=Math.ceil(this.length/t)*t,r=new Uint8Array(e);let n=0;for(const s of this.parts)r.set(s,n),n+=s.byteLength;return r}},xt=t=>d(void 0,null,function*(){const{maxFileSize:e,shardSize:r}=Ke;if(t.size<e)return[t];const n=yield tt(t);if(n.splitCount>1)throw new Error("A shard of a split GGUF is bigger than 4GB, please split the model into smaller shards");const{tensors:s,alignment:a,dataStart:l}=n,o=t.size-l,c=[];let i=0;s.forEach((h,u)=>{const A=u+1<s.length?s[u+1].offset:o;if(A<h.offset||u===0&&h.offset!==0)throw new Error("GGUF tensors are not stored in order");(c.length===0||A-i>r)&&(c.push([]),i=h.offset),c[c.length-1].push(h)});const f=n.kvs.find(h=>h.key===Xe),g=(t.name||"model").replace(/\.gguf$/i,""),y=h=>String(h).padStart(5,"0");return c.map((h,u)=>{const A=h[0].offset,k=u+1<c.length?c[u+1][0].offset:o,_=u===0?n.kvs.filter(U=>!U.key.startsWith("split.")):f?[f]:[],w=new Rt;w.u32(Qe),w.u32(n.version),w.u64(h.length),w.u64(_.length+3);for(const U of _)w.bytes(U.raw);w.str(kt),w.u32(2),w.u16(u),w.str(Ze),w.u32(2),w.u16(c.length),w.str(Mt),w.u32(5),w.i32(s.length);for(const U of h)w.bytes(U.raw),w.u64(U.offset-A);const R=w.finish(a),I=t.slice(l+A,l+k);return new File([R,I],`${g}-${y(u+1)}-of-${y(c.length)}.gguf`)})}),nt=1,rt={erro_evt:{name:"erro_evt",structName:"glue_msg_error",className:"GlueMsgError",fields:[{type:"str",name:"message",isNullable:!1}]},load_req:{name:"load_req",structName:"glue_msg_load_req",className:"GlueMsgLoadReq",fields:[{type:"arr_str",name:"model_paths",isNullable:!1},{type:"str",name:"mmproj_path",isNullable:!0},{type:"bool",name:"n_ctx_auto",isNullable:!1},{type:"bool",name:"use_mmap",isNullable:!1},{type:"bool",name:"use_mlock",isNullable:!1},{type:"int",name:"n_gpu_layers",isNullable:!1},{type:"bool",name:"token_embd_on_gpu",isNullable:!0},{type:"int",name:"rpc_mem_max",isNullable:!0},{type:"int",name:"n_ctx",isNullable:!1},{type:"int",name:"n_threads",isNullable:!1},{type:"str",name:"model_alias",isNullable:!0},{type:"int",name:"log_level",isNullable:!0},{type:"bool",name:"embeddings",isNullable:!0},{type:"bool",name:"offload_kqv",isNullable:!0},{type:"int",name:"n_batch",isNullable:!0},{type:"int",name:"n_ubatch",isNullable:!0},{type:"int",name:"n_parallel",isNullable:!0},{type:"str",name:"pooling_type",isNullable:!0},{type:"str",name:"rope_scaling_type",isNullable:!0},{type:"float",name:"rope_freq_base",isNullable:!0},{type:"float",name:"rope_freq_scale",isNullable:!0},{type:"float",name:"yarn_ext_factor",isNullable:!0},{type:"float",name:"yarn_attn_factor",isNullable:!0},{type:"float",name:"yarn_beta_fast",isNullable:!0},{type:"float",name:"yarn_beta_slow",isNullable:!0},{type:"int",name:"yarn_orig_ctx",isNullable:!0},{type:"str",name:"cache_type_k",isNullable:!0},{type:"str",name:"cache_type_v",isNullable:!0},{type:"bool",name:"kv_unified",isNullable:!0},{type:"bool",name:"flash_attn",isNullable:!0},{type:"bool",name:"swa_full",isNullable:!0},{type:"int",name:"n_ctx_checkpoints",isNullable:!0},{type:"int",name:"checkpoint_min_step",isNullable:!0},{type:"str",name:"chat_template",isNullable:!0},{type:"bool",name:"jinja",isNullable:!0},{type:"arr_str",name:"default_template_kwargs_keys",isNullable:!0},{type:"arr_str",name:"default_template_kwargs_vals",isNullable:!0},{type:"bool",name:"reasoning",isNullable:!0},{type:"int",name:"image_min_tokens",isNullable:!0},{type:"int",name:"image_max_tokens",isNullable:!0},{type:"bool",name:"warmup",isNullable:!0},{type:"bool",name:"no_kv_offload",isNullable:!0},{type:"bool",name:"mmproj_offload",isNullable:!0},{type:"bool",name:"cont_batching",isNullable:!0},{type:"int",name:"n_keep",isNullable:!0},{type:"bool",name:"ctx_shift",isNullable:!0},{type:"bool",name:"cache_idle_slots",isNullable:!0},{type:"int",name:"n_cache_reuse",isNullable:!0},{type:"arr_str",name:"lora_paths",isNullable:!0},{type:"arr_float",name:"lora_scales",isNullable:!0},{type:"bool",name:"lora_init_without_apply",isNullable:!0},{type:"str",name:"spec_draft_model",isNullable:!0},{type:"int",name:"spec_draft_ngl",isNullable:!0},{type:"int",name:"spec_draft_n_max",isNullable:!0},{type:"int",name:"spec_draft_n_min",isNullable:!0},{type:"float",name:"spec_draft_p_min",isNullable:!0},{type:"int",name:"spec_draft_threads",isNullable:!0},{type:"int",name:"spec_draft_threads_batch",isNullable:!0},{type:"str",name:"spec_type",isNullable:!0},{type:"int",name:"spec_ngram_simple_size_n",isNullable:!0},{type:"int",name:"spec_ngram_simple_size_m",isNullable:!0},{type:"int",name:"spec_ngram_simple_min_hits",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_min",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_max",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_match",isNullable:!0},{type:"arr_str",name:"kv_overrides_keys",isNullable:!0},{type:"arr_str",name:"kv_overrides_vals",isNullable:!0},{type:"int",name:"reasoning_budget_tokens",isNullable:!0},{type:"str",name:"reasoning_budget_message",isNullable:!0},{type:"str",name:"reasoning_format",isNullable:!0},{type:"bool",name:"skip_chat_parsing",isNullable:!0},{type:"bool",name:"prefill_assistant",isNullable:!0}]},load_res:{name:"load_res",structName:"glue_msg_load_res",className:"GlueMsgLoadRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"n_rpc_workers",isNullable:!1},{type:"int",name:"n_ctx",isNullable:!1},{type:"int",name:"n_batch",isNullable:!1},{type:"int",name:"n_ubatch",isNullable:!1},{type:"int",name:"n_vocab",isNullable:!1},{type:"int",name:"n_ctx_train",isNullable:!1},{type:"int",name:"n_embd",isNullable:!1},{type:"int",name:"n_layer",isNullable:!1},{type:"arr_str",name:"metadata_key",isNullable:!1},{type:"arr_str",name:"metadata_val",isNullable:!1},{type:"int",name:"token_bos",isNullable:!1},{type:"int",name:"token_eos",isNullable:!1},{type:"int",name:"token_eot",isNullable:!1},{type:"arr_int",name:"list_tokens_eog",isNullable:!1},{type:"bool",name:"add_bos_token",isNullable:!1},{type:"bool",name:"add_eos_token",isNullable:!1},{type:"bool",name:"has_encoder",isNullable:!1},{type:"int",name:"token_decoder_start",isNullable:!1},{type:"str",name:"media_marker",isNullable:!1},{type:"bool",name:"has_image_input",isNullable:!1},{type:"bool",name:"has_audio_input",isNullable:!1},{type:"bool",name:"has_video_input",isNullable:!1},{type:"bool",name:"has_audio_output",isNullable:!1},{type:"bool",name:"has_chat",isNullable:!1},{type:"bool",name:"has_audio_stream",isNullable:!1},{type:"bool",name:"has_live_asr",isNullable:!1},{type:"bool",name:"has_audio_duplex",isNullable:!1},{type:"int",name:"audio_input_rate",isNullable:!1},{type:"int",name:"audio_output_rate",isNullable:!1},{type:"int",name:"audio_output_channels",isNullable:!1},{type:"arr_str",name:"audio_voices",isNullable:!1}]},cmpl_req:{name:"cmpl_req",structName:"glue_msg_completion_req",className:"GlueMsgCompletionReq",fields:[{type:"bool",name:"is_chat",isNullable:!1},{type:"bool",name:"is_asr",isNullable:!1},{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},cmpl_res:{name:"cmpl_res",structName:"glue_msg_completion_res",className:"GlueMsgCompletionRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},embd_req:{name:"embd_req",structName:"glue_msg_embedding_req",className:"GlueMsgEmbeddingReq",fields:[{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},embd_res:{name:"embd_res",structName:"glue_msg_embedding_res",className:"GlueMsgEmbeddingRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rrnk_req:{name:"rrnk_req",structName:"glue_msg_rerank_req",className:"GlueMsgRerankReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},rrnk_res:{name:"rrnk_res",structName:"glue_msg_rerank_res",className:"GlueMsgRerankRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},sys1_req:{name:"sys1_req",structName:"glue_msg_systemone_req",className:"GlueMsgSystemoneReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},sys1_res:{name:"sys1_res",structName:"glue_msg_systemone_res",className:"GlueMsgSystemoneRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},tts__req:{name:"tts__req",structName:"glue_msg_tts_req",className:"GlueMsgTtsReq",fields:[{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},tts__res:{name:"tts__res",structName:"glue_msg_tts_res",className:"GlueMsgTtsRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rtst_req:{name:"rtst_req",structName:"glue_msg_realtime_start_req",className:"GlueMsgRealtimeStartReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},rtst_res:{name:"rtst_res",structName:"glue_msg_realtime_start_res",className:"GlueMsgRealtimeStartRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rtsd_req:{name:"rtsd_req",structName:"glue_msg_realtime_send_req",className:"GlueMsgRealtimeSendReq",fields:[{type:"int",name:"req_id",isNullable:!1},{type:"str",name:"data_json",isNullable:!1}]},rtsd_res:{name:"rtsd_res",structName:"glue_msg_realtime_send_res",className:"GlueMsgRealtimeSendRes",fields:[{type:"bool",name:"success",isNullable:!1}]},gres_req:{name:"gres_req",structName:"glue_msg_get_result_req",className:"GlueMsgGetResultReq",fields:[{type:"int",name:"req_id",isNullable:!1}]},gres_res:{name:"gres_res",structName:"glue_msg_get_result_res",className:"GlueMsgGetResultRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"bool",name:"has_more",isNullable:!1},{type:"bool",name:"is_error",isNullable:!1},{type:"str",name:"data_json",isNullable:!1},{type:"raw",name:"data_raw",isNullable:!1}]},cncl_req:{name:"cncl_req",structName:"glue_msg_cancel_req",className:"GlueMsgCancelReq",fields:[{type:"int",name:"req_id",isNullable:!1}]},cncl_res:{name:"cncl_res",structName:"glue_msg_cancel_res",className:"GlueMsgCancelRes",fields:[{type:"bool",name:"success",isNullable:!1}]},slsv_req:{name:"slsv_req",structName:"glue_msg_slot_save_req",className:"GlueMsgSlotSaveReq",fields:[{type:"int",name:"id_slot",isNullable:!1}]},slsv_res:{name:"slsv_res",structName:"glue_msg_slot_save_res",className:"GlueMsgSlotSaveRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"n_tokens",isNullable:!1},{type:"raw",name:"data",isNullable:!1}]},slrs_req:{name:"slrs_req",structName:"glue_msg_slot_restore_req",className:"GlueMsgSlotRestoreReq",fields:[{type:"int",name:"id_slot",isNullable:!1},{type:"raw",name:"data",isNullable:!1}]},slrs_res:{name:"slrs_res",structName:"glue_msg_slot_restore_res",className:"GlueMsgSlotRestoreRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"n_tokens",isNullable:!1}]},tokn_req:{name:"tokn_req",structName:"glue_msg_tokenize_req",className:"GlueMsgTokenizeReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},tokn_res:{name:"tokn_res",structName:"glue_msg_tokenize_res",className:"GlueMsgTokenizeRes",fields:[{type:"str",name:"data_json",isNullable:!1}]},dtkn_req:{name:"dtkn_req",structName:"glue_msg_detokenize_req",className:"GlueMsgDetokenizeReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},dtkn_res:{name:"dtkn_res",structName:"glue_msg_detokenize_res",className:"GlueMsgDetokenizeRes",fields:[{type:"str",name:"data_json",isNullable:!1}]},tbop_req:{name:"tbop_req",structName:"glue_msg_test_backend_ops_req",className:"GlueMsgTestBackendOpsReq",fields:[{type:"arr_str",name:"args",isNullable:!1}]},tbop_res:{name:"tbop_res",structName:"glue_msg_test_backend_ops_res",className:"GlueMsgTestBackendOpsRes",fields:[{type:"int",name:"retcode",isNullable:!1},{type:"bool",name:"success",isNullable:!1}]}},Z=new Uint8Array([71,76,85,69]),Ne=0,Ct=1,Pt=2,Ft=3,Tt=4,It=5,Ut=6,Lt=7,Dt=8,qt=9,Ot=10,st={str:Tt,int:Pt,float:Ft,bool:Ct,raw:It,arr_str:qt,arr_int:Lt,arr_float:Dt,arr_bool:Ut,arr_raw:Ot,null:Ne};function Wt(t){let e=0;const r=new DataView(t.buffer),n=()=>{const _=r.getUint32(e,!0);return e+=4,_},s=()=>{const _=r.getInt32(e,!0);return e+=4,_},a=()=>{const _=r.getFloat32(e,!0);return e+=4,_},l=()=>n()!==0,o=_=>{const w=_??n(),R=new TextDecoder().decode(t.slice(e,e+w));return e+=w,R},c=()=>{const _=n(),w=t.slice(e,e+_);return e+=_,w},i=_=>{const w=n(),R=new Array(w);for(let I=0;I<w;I++)R[I]=_();return R},f=()=>null,g=_=>{switch(_.type){case"str":return o();case"int":return s();case"float":return a();case"bool":return l();case"raw":return c();case"arr_str":return i(o);case"arr_int":return i(s);case"arr_float":return i(a);case"arr_bool":return i(l);case"arr_raw":return i(c);case"null":return f()}},y=t[0]===Z[0]&&t[1]===Z[1]&&t[2]===Z[2]&&t[3]===Z[3];if(e+=4,!y)throw new Error("Invalid magic number");if(n()!==nt)throw new Error("Invalid version number");const u=o(8),A=rt[u];if(!A)throw new Error(`Unknown message name: ${u}`);const k={_name:u};for(const _ of A.fields){const w=n();if(w===Ne){if(!_.isNullable)throw new Error(`${u}: Expect field ${_.name} to be non-nullable`);k[_.name]=null;continue}if(w!==st[_.type])throw new Error(`${u}: Expect field ${_.name} to have type ${_.type}`);k[_.name]=g(_)}return k}function zt(t){const e=rt[t._name];if(!e)throw new Error(`Unknown message name: ${t._name}`);const r=[],n=h=>{const u=new ArrayBuffer(4);new DataView(u).setUint32(0,h,!0),r.push(new Uint8Array(u))},s=h=>{const u=new ArrayBuffer(4);new DataView(u).setInt32(0,h,!0),r.push(new Uint8Array(u))},a=h=>{const u=new ArrayBuffer(4);new DataView(u).setFloat32(0,h,!0),r.push(new Uint8Array(u))},l=h=>{n(h?1:0)},o=h=>{const u=new TextEncoder().encode(h);n(u.byteLength),r.push(u)},c=h=>{n(h.byteLength),r.push(h)},i=(h,u)=>{n(h.length);for(const A of h)u(A)};r.push(Z),n(nt);{const h=new TextEncoder().encode(t._name);r.push(h)}for(const h of e.fields){const u=t[h.name];if(!h.isNullable&&u==null)throw new Error(`${t._name}: Expect field ${h.name} to be non-nullable`);if(u==null){n(Ne);continue}switch(n(st[h.type]),h.type){case"str":o(u);break;case"int":s(u);break;case"float":a(u);break;case"bool":l(u);break;case"raw":c(u);break;case"arr_str":i(u,o);break;case"arr_int":i(u,s);break;case"arr_float":i(u,a);break;case"arr_bool":i(u,l);break;case"arr_raw":i(u,c);break}}const f=r.reduce((h,u)=>h+u.byteLength,0),g=new Uint8Array(f);let y=0;for(const h of r)g.set(h,y),y+=h.byteLength;return g}new TextDecoder;var Se=/-(\d{5})-of-(\d{5})\.gguf(?:\?.*)?$/,Ee=t=>{const e=t.match(Se);return e?{baseURL:t.replace(Se,""),current:parseInt(e[1]),total:parseInt(e[2])}:{baseURL:t,current:1,total:1}},jt=t=>{t.every(r=>!!r.name)&&t.length>1&&t.sort((n,s)=>{const a=Ee(n.name),l=Ee(s.name);return a.current-l.current})},$t=t=>new Promise(e=>setTimeout(e,t)),Re=t=>typeof document>"u"?new URL(t,self.location.href).href:new URL(t,document.baseURI).href,xe=(t,e)=>Array(Math.max(e-String(t).length+1,0)).join("0")+t,ie=t=>t.reduce((e,r)=>e+r,0),le=t=>!!(t!=null&&t.startsWith),at="mmproj.gguf",lt="draft.gguf",Ce=t=>d(void 0,null,function*(){let e;try{e=yield Et(t)}catch{return{role:"model"}}if(e.arch==="clip")return{role:"mmproj"};if(e.type==="adapter")return{role:"lora"};if(e.arch==="dflash")return{role:"draft",spec_type:"draft-dflash"};if(e.arch==="eagle3")return{role:"draft",spec_type:"draft-eagle3"};if(e.splitCount<=1){const r=new Set,n=new Set;for(const s of e.tensorNames){const a=s.match(/^blk\.(\d+)\.(nextn\.)?/);a&&(r.add(a[1]),a[2]&&n.add(a[1]))}if(n.size>0&&[...r].every(s=>n.has(s)))return{role:"draft",spec_type:"draft-mtp"}}return{role:"model"}}),Gt=(t,e,...r)=>d(void 0,[t,e,...r],function*(n,s,a=[]){const l=[];let o=null,c=null;const i=[...a],f=(k,_)=>{if(c)throw new Error("More than one speculative draft model is given");c={blob:k,spec_type:_}};if(s){const k=yield Ce(s);f(s,k.role==="draft"?k.spec_type:"draft-simple")}for(const k of n){const _=yield Ce(k);if(_.role==="mmproj"){if(o)throw new Error("More than one mmproj file is given");o=k}else _.role==="lora"?i.push(k):_.role==="draft"?f(k,_.spec_type):l.push(k)}if(l.length===0)throw new Error("No model file is given");l.length===1&&l.splice(0,1,...yield xt(l[0])),jt(l);const g=l.map((k,_)=>({blob:k,name:`model-${xe(_+1,5)}-of-${xe(l.length,5)}.gguf`})),y=o?{blob:o,name:at}:null,h=c,u=h?{blob:h.blob,name:lt,spec_type:h.spec_type}:null,A=i.map((k,_)=>({blob:k,name:`lora-${_+1}.gguf`}));return{llm:g,mmproj:y,draft:u,loras:A,all:[...g,...y?[y]:[],...u?[{blob:u.blob,name:u.name}]:[],...A]}}),Pe=()=>(t=>d(void 0,null,function*(){try{return typeof MessageChannel<"u"&&new MessageChannel().port1.postMessage(new SharedArrayBuffer(1)),WebAssembly.validate(t)}catch{return!1}}))(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,5,4,1,3,1,1,10,11,1,9,0,65,0,254,16,2,0,26,11])),Bt=()=>d(void 0,null,function*(){return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,8,1,6,0,6,64,25,11,11]))}),Ht=()=>d(void 0,null,function*(){return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))}),ae=()=>!!WebAssembly.Suspending,Fe=()=>!!navigator.gpu,ot=()=>WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,0,253,15,65,0,253,15,253,128,2,11])),Jt=()=>d(void 0,null,function*(){if(!(yield Bt()))throw new Error("WebAssembly runtime does not support exception handling");if(!(yield Ht()))throw new Error("WebAssembly runtime does not support SIMD")}),ce=()=>!!navigator.userAgent.match(/Firefox\/([0-9\.]+)(?:\s|$)/),Yt=/^.*\.gguf(?:\?.*)?$/,Vt=t=>Yt.test(t),it=()=>!!navigator.userAgent.match(/Version\/([0-9\._]+).*Mobile.*Safari.*/),ct=t=>{const e=URL.createObjectURL(le(t)?new Blob([t],{type:"text/javascript"}):t);return new Worker(e,{type:"module"})},Kt=t=>(...e)=>{let r=[],n,s;return r.push(new Promise((a,l)=>{n=a,s=l})),t(...e,(a,l,o)=>{if(o){s(o);return}n([a,l]),r.push(new Promise((c,i)=>{n=c,s=i}))}),(function(){return Me(this,null,function*(){let a;for(let l=0,o=!1;!o;l++)[a,o]=yield new J(r[l]),delete r[l],a!==void 0&&(yield a)})})()},re=t=>ae()||t,Qt=()=>!ae()||!ot(),Te=16,Ie={autoMinSize:2.5*1024*1024*1024,mainMemMax:3584},de="b12637-0b51bb2",Xt=`// Start the main llama.cpp
let wllamaMalloc;
let wllamaStart;
let wllamaAction;
let wllamaExit;
let wllamaDebug;
let wllamaRpcServe;

let Module = null;
let lastStack = '';
let isAborted = false;
let hasMultithread = false;

//////////////////////////////////////////////////////////////
// UTILS
//////////////////////////////////////////////////////////////

// send message back to main thread
const msg = (data, transfer) => postMessage(data, transfer);

// Convert CPP log into JS log
const cppLogToJSLog = (line) => {
  const matched = line.match(/@@(DEBUG|INFO|WARN|ERROR)@@(.*)/);
  return !!matched
    ? {
        level: (matched[1] === 'INFO' ? 'debug' : matched[1]).toLowerCase(),
        text: matched[2],
      }
    : { level: 'log', text: line };
};

const getHeapU8 = () => {
  const buffer = Module.wasmMemory.buffer;
  return new Uint8Array(buffer);
};

// Get module config that forwards stdout/err to main thread
const getWModuleConfig = (_argMainScriptBlob, wasmModule) => {
  var pathConfig = RUN_OPTIONS.pathConfig;
  var pthreadPoolSize = RUN_OPTIONS.nbThread;
  var argMainScriptBlob = _argMainScriptBlob;

  hasMultithread = pthreadPoolSize > 1;

  msg({
    verb: 'console.debug',
    args: [
      \`Multithread enabled: \${hasMultithread}, pthreadPoolSize: \${pthreadPoolSize}\`,
    ],
  });

  if (!pathConfig['wllama.wasm']) {
    throw new Error('"wllama.wasm" is missing in pathConfig');
  }
  return {
    noInitialRun: true,
    // wasm is compiled by main thread; onSuccess needs the module to share it with pthreads
    instantiateWasm: function (imports, onSuccess) {
      WebAssembly.instantiate(wasmModule, imports)
        .then((instance) => onSuccess(instance, wasmModule))
        .catch(handleError);
      return {};
    },
    print: function (text) {
      if (arguments.length > 1)
        text = Array.prototype.slice.call(arguments).join(' ');
      msg({ verb: 'console.log', args: [text] });
    },
    printErr: function (text) {
      if (arguments.length > 1)
        text = Array.prototype.slice.call(arguments).join(' ');
      if (text.startsWith('@@STACK@@')) {
        lastStack = text.slice('@@STACK@@'.length);
        return;
      }
      const logLine = cppLogToJSLog(text);
      msg({ verb: 'console.' + logLine.level, args: [logLine.text] });
    },
    locateFile: function (filename, basePath) {
      const p = pathConfig[filename];
      const truncate = (str) =>
        str.length > 128 ? \`\${str.substr(0, 128)}...\` : str;
      if (filename.match(/wllama\\.worker\\.js/)) {
        msg({
          verb: 'console.error',
          args: [
            '"wllama.worker.js" is removed from v2.2.1. Hint: make sure to clear browser\\'s cache.',
          ],
        });
      } else {
        msg({
          verb: 'console.debug',
          args: [\`Loading "\${filename}" from "\${truncate(p)}"\`],
        });
        return p;
      }
    },
    mainScriptUrlOrBlob: hasMultithread
      ? argMainScriptBlob
      : 'throw new Error("Multithreading is not enabled")',
    pthreadPoolSize: hasMultithread ? pthreadPoolSize : 0,
    wasmMemory: hasMultithread ? getWasmMemory() : null,
    onAbort: function (reason) {
      isAborted = true;
      rpcFailAll();
      // the reason can be an Error (for example a failed wasm instantiate)
      const message = reason?.message ?? String(reason);
      msg({ verb: 'signal.abort', args: ['abort', message, lastStack, null] });
    },
    onExit: function (code) {
      isAborted = true;
      const callstack = new Error().stack.toString();
      msg({
        verb: 'signal.abort',
        args: ['abort', 'exit(' + code + ')', callstack, null],
      });
    },
  };
};

// Get the memory to be used by wasm. (Only used in multi-thread mode)
// Because we have a weird OOM issue on iOS, we need to try some values
// See: https://github.com/emscripten-core/emscripten/issues/19144
//      https://github.com/godotengine/godot/issues/70621
const getWasmMemory = () => {
  let minBytes = 128 * 1024 * 1024;
  let maxBytes = 4096 * 1024 * 1024;
  let stepBytes = 128 * 1024 * 1024;
  while (maxBytes > minBytes) {
    try {
      const wasmMemory = new WebAssembly.Memory({
        initial: minBytes / 65536,
        maximum: maxBytes / 65536,
        shared: true,
      });
      return wasmMemory;
    } catch (e) {
      maxBytes -= stepBytes;
      continue; // retry
    }
  }
  throw new Error('Cannot allocate WebAssembly.Memory');
};

//////////////////////////////////////////////////////////////
// HEAPFS PATCH
//////////////////////////////////////////////////////////////

/**
 * By default, emscripten uses memfs. The way it works is by
 * allocating new Uint8Array in javascript heap. This is not good
 * because it requires files to be copied to wasm heap each time
 * a file is read.
 *
 * HeapFS is an alternative, which resolves this problem by
 * allocating space for file directly inside wasm heap. This
 * allows us to mmap without doing any copy.
 *
 * For llama.cpp, this is great because we use MAP_SHARED
 *
 * Ref: https://github.com/ngxson/wllama/pull/39
 * Ref: https://github.com/emscripten-core/emscripten/blob/main/src/library_memfs.js
 */

const fsNameToFile = {}; // map Name => File
const fsIdToFile = {}; // map ID => File
let currFileId = 0;

// Patch and redirect memfs calls to wllama
const patchHeapFS = () => {
  const m = Module;
  // save functions
  m.MEMFS.stream_ops._read = m.MEMFS.stream_ops.read;
  m.MEMFS.stream_ops._write = m.MEMFS.stream_ops.write;
  m.MEMFS.stream_ops._llseek = m.MEMFS.stream_ops.llseek;
  m.MEMFS.stream_ops._allocate = m.MEMFS.stream_ops.allocate;
  m.MEMFS.stream_ops._mmap = m.MEMFS.stream_ops.mmap;
  m.MEMFS.stream_ops._msync = m.MEMFS.stream_ops.msync;

  const patchStream = (stream) => {
    const name = stream.node.name;
    if (fsNameToFile[name]) {
      const f = fsNameToFile[name];
      const ptr = Number(f.ptr);
      stream.node.contents = getHeapU8().subarray(ptr, ptr + f.size);
      stream.node.usedBytes = f.size;
    }
  };

  // replace "read" functions
  m.MEMFS.stream_ops.read = function (
    stream,
    buffer,
    offset,
    length,
    position
  ) {
    patchStream(stream);
    return m.MEMFS.stream_ops._read(stream, buffer, offset, length, position);
  };
  m.MEMFS.ops_table.file.stream.read = m.MEMFS.stream_ops.read;

  // replace "llseek" functions
  m.MEMFS.stream_ops.llseek = function (stream, offset, whence) {
    patchStream(stream);
    return m.MEMFS.stream_ops._llseek(stream, offset, whence);
  };
  m.MEMFS.ops_table.file.stream.llseek = m.MEMFS.stream_ops.llseek;

  // replace "mmap" functions
  m.MEMFS.stream_ops.mmap = function (stream, length, position, prot, flags) {
    patchStream(stream);
    const name = stream.node.name;
    if (fsNameToFile[name]) {
      const f = fsNameToFile[name];
      const mmapPtr = f.ptr + position;
      return {
        ptr: mmapPtr,
        allocated: false,
      };
    } else {
      return m.MEMFS.stream_ops._mmap(stream, length, position, prot, flags);
    }
  };
  m.MEMFS.ops_table.file.stream.mmap = m.MEMFS.stream_ops.mmap;

  // mount FS
  m.FS.mkdir('/models');
  m.FS.mount(m.MEMFS, { root: '.' }, '/models');
};

// Allocate a new file in wllama heapfs, returns file ID
const heapfsAlloc = (name, size, allocBuffer) => {
  if (size < 1) {
    throw new Error('File size must be bigger than 0');
  }
  const m = Module;
  // >>> 0: a wasm32 pointer above 2GB arrives as a negative number
  const ptr = allocBuffer ? m.mmapAlloc(size) >>> 0 : 0;
  const file = {
    ptr: ptr,
    size: size,
    id: currFileId++,
  };
  fsIdToFile[file.id] = file;
  fsNameToFile[name] = file;
  return file.id;
};

// Add new file to wllama heapfs, return number of written bytes
const heapfsWrite = (id, buffer, offset) => {
  if (fsIdToFile[id]) {
    const { ptr, size } = fsIdToFile[id];
    const afterWriteByte = offset + buffer.byteLength;
    if (afterWriteByte > size) {
      throw new Error(
        \`File ID \${id} write out of bound, afterWriteByte = \${afterWriteByte} while size = \${size}\`
      );
    }
    getHeapU8().set(buffer, Number(ptr) + offset);
    return buffer.byteLength;
  } else {
    throw new Error(\`File ID \${id} not found in heapfs\`);
  }
};

//////////////////////////////////////////////////////////////
// ASYNC FILE READ
//////////////////////////////////////////////////////////////

let isAwaitReading = false;
let pendingReadPromise = null;
let pendingReadResolve = null;
let pendingReadReject = null;

const _stripModelsPrefix = (path) => path.replace(/^\\/?models\\//, '');

// reads are split in chunks of READ_CHUNK at most (postMessage cannot send an ArrayBuffer bigger than 2GB).
// Each chunk is a new ArrayBuffer, garbage once copied to the heap: small chunks keep that garbage small while loading.
// llama.cpp uploads the weights to the GPU and to rpc workers in reads of 1MB, one round trip to the main thread each,
// so sequential reads get a read-ahead that grows (8 times the read, then 4 times more each time) up to READ_CHUNK; other reads (small tensors, the loader jumps between them) get only what they ask for
const READ_CHUNK = 32 * 1024 * 1024;
let readAhead = null; // { name, offset, bytes }: the rest of the last chunk
let seqName = null; // the next sequential read is name at seqNext
let seqNext = -1;
let seqWindow = 0;

// Files of the OPFS cache are read with a sync access handle, straight into the heap: no Blob, no round trip to the main thread
// (12-25x faster on Android). It is opened when needed and closed after each wasm call, so the cache can change the file in between
const opfsFiles = {}; // name -> { path (in OPFS), size, access, failed }

// returns the number of bytes read, or -1 to read the Blob instead
const opfsRead = async (name, offset, req_size, out_ptr) => {
  const f = opfsFiles[name];
  if (!f || f.failed) return -1;
  try {
    if (!f.access) {
      let dir = await navigator.storage.getDirectory();
      for (const d of f.path.slice(0, -1))
        dir = await dir.getDirectoryHandle(d);
      const handle = await dir.getFileHandle(f.path[f.path.length - 1]);
      f.access = await handle.createSyncAccessHandle({ mode: 'read-only' });
      if (f.access.getSize() !== f.size) {
        throw new Error('the file in the cache changed');
      }
      if (!f.used) {
        f.used = true;
        msg({
          verb: 'console.debug',
          args: [\`Reading \${name} with an OPFS sync access handle\`],
        });
      }
    }
    return f.access.read(getHeapU8().subarray(out_ptr, out_ptr + req_size), {
      at: offset,
    });
  } catch (err) {
    // for example: another tab has the file open, or the browser does not have sync access handles
    f.failed = true;
    msg({
      verb: 'console.warn',
      args: [
        \`Cannot read \${name} with an OPFS sync access handle, reading the Blob instead: \${err}\`,
      ],
    });
    return -1;
  }
};

const opfsCloseAll = () => {
  for (const f of Object.values(opfsFiles)) {
    if (f.access) {
      try {
        f.access.close();
      } catch {}
      f.access = null;
    }
  }
};

// Called from EM_ASYNC_JS stub in cpp/wllama-patch.cpp (path is already a JS string)
const _wllama_js_file_read = async (path, offset, req_size, out_ptr) => {
  const name = _stripModelsPrefix(path);
  const n = await opfsRead(name, offset, req_size, out_ptr);
  if (n >= 0) return n;
  let total = 0;
  while (total < req_size) {
    const pos = offset + total;
    const left = req_size - total;
    const ra = readAhead;
    if (
      ra &&
      ra.name === name &&
      pos >= ra.offset &&
      pos < ra.offset + ra.bytes.length
    ) {
      const start = pos - ra.offset;
      const n = Math.min(left, ra.bytes.length - start);
      getHeapU8().set(ra.bytes.subarray(start, start + n), out_ptr + total);
      total += n;
      seqName = name;
      seqNext = pos + n;
      continue;
    }
    const sequential = name === seqName && pos === seqNext;
    seqWindow = sequential ? Math.max(seqWindow * 4, left * 8) : 0;
    const size = Math.min(READ_CHUNK, Math.max(left, seqWindow));
    const bytes = await readFileBytes(name, pos, size);
    const n = Math.min(left, bytes.length);
    getHeapU8().set(bytes.subarray(0, n), out_ptr + total);
    total += n;
    readAhead = bytes.length > n ? { name, offset: pos, bytes } : null;
    seqName = name;
    seqNext = pos + n;
    if (n < left && bytes.length < size) break; // end of file
  }
  return total;
};

const readFileBytes = async (name, offset, req_size) => {
  pendingReadPromise = new Promise((res, rej) => {
    pendingReadResolve = res;
    pendingReadReject = rej;
  });
  isAwaitReading = true;

  postMessage({ verb: 'fs.read_req', args: [name, offset, req_size] });

  let data;
  try {
    data = await pendingReadPromise;
  } finally {
    isAwaitReading = false;
    pendingReadPromise = null; // do not keep the read buffer alive
    pendingReadResolve = null;
    pendingReadReject = null;
  }
  return new Uint8Array(data);
};

//////////////////////////////////////////////////////////////
// MAIN CODE
//////////////////////////////////////////////////////////////

const callWrapper = (name, ret, args, isAsync) => {
  const fn = Module.cwrap(
    name,
    ret,
    args,
    isAsync ? { async: true } : undefined
  );
  return async (action, req) => {
    // console.log(\`Calling \${name} with action:\`, action, 'and req:', req);
    let result;
    try {
      if (args.length === 2) {
        result = isAsync ? await fn(action, req) : fn(action, req);
      } else {
        result = fn();
      }
    } catch (ex) {
      console.error(ex);
      throw ex;
    }
    return result;
  };
};

// re-entering the wasm while a call is suspended (JSPI / asyncify) corrupts its state, so only one call runs at a time and the rest wait in the queue
let wasmCallBusy = false;
const wasmCallQueue = [];

const runWasmCall = async (callbackId, fn) => {
  if (isAborted) {
    // the wasm is dead, fail fast instead of calling into it
    msg({ callbackId, err: 'wllama has crashed, please reload the module' });
    return;
  }
  if (wasmCallBusy) {
    wasmCallQueue.push({ callbackId, fn });
    return;
  }
  wasmCallBusy = true;
  try {
    await fn();
  } finally {
    opfsCloseAll();
    wasmCallBusy = false;
    if (isAborted) {
      // do not touch the wasm again after it aborted; the main thread already rejected the queued tasks
      wasmCallQueue.length = 0;
    } else {
      const next = wasmCallQueue.shift();
      if (next) runWasmCall(next.callbackId, next.fn);
    }
  }
};

const runAction = async (data) => {
  const { args, callbackId } = data;
  const argAction = args[0];
  const argEncodedMsg = args[1];
  try {
    // >>> 0: a wasm32 pointer above 2GB arrives as a negative number
    const inputPtr = (await wllamaMalloc(argEncodedMsg.byteLength, 0)) >>> 0;
    // copy data to wasm heap
    const inputBuffer = new Uint8Array(
      getHeapU8().buffer,
      Number(inputPtr),
      argEncodedMsg.byteLength
    );
    inputBuffer.set(argEncodedMsg, 0);
    const outputPtr = (await wllamaAction(argAction, inputPtr)) >>> 0;
    if (!Number(outputPtr)) {
      msg({
        callbackId,
        err: \`Action "\${argAction}" failed, see the native log\`,
      });
      return;
    }
    // length of output buffer is written at the first 4 bytes of input buffer
    const outputLen = new Uint32Array(
      getHeapU8().buffer,
      Number(inputPtr),
      1
    )[0];
    // copy the output buffer to JS heap
    const outputBuffer = new Uint8Array(outputLen);
    const outputSrcView = new Uint8Array(
      getHeapU8().buffer,
      Number(outputPtr),
      outputLen
    );
    outputBuffer.set(outputSrcView, 0); // copy it
    msg({ callbackId, result: outputBuffer }, [outputBuffer.buffer]);
  } catch (err) {
    handleError(err);
  }
};

function handleError(err) {
  // If WASM already aborted, onAbort already sent signal.abort; skip to avoid
  // re-reporting the resulting WebAssembly.RuntimeError as a JS exception.
  if (isAborted) return;

  const message = err ? err.message || String(err) : 'Unknown error';
  const stack = err ? err.stack || String(err) : '';
  msg({
    verb: 'signal.abort',
    args: ['exception', message, stack, err],
  });
}

onmessage = async (e) => {
  if (!e.data) return;
  const { verb, args, callbackId } = e.data;

  // fs.read_res arrives while wasm is JSPI-suspended; resolve the pending promise.
  if (verb === 'fs.read_res') {
    if (pendingReadResolve) {
      pendingReadResolve(args[0]);
    }
    return;
  }

  // Guard: while awaiting a file read, reject any other incoming task.
  if (isAwaitReading) {
    if (callbackId) {
      msg({
        callbackId,
        err: 'Worker is suspended waiting for file data (JSPI)',
      });
    }
    return;
  }

  if (!callbackId) {
    msg({ verb: 'console.error', args: ['callbackId is required', e.data] });
    return;
  }

  if (verb === 'module.init') {
    const argMainScriptBlob = args[0];
    const argUseAsyncFile = args[1];
    const argWasmModule = args[2];
    const argRpc = args[3]; // { env, channels } of the rpc workers
    try {
      Module = getWModuleConfig(argMainScriptBlob, argWasmModule);
      if (argRpc) {
        rpcSetChannels(argRpc.channels);
        // ggml-rpc does its I/O in a thread per server: send the channels to the pthread workers, and add one thread per server (the exception to the pool size rule, see README-dev.md)
        const BaseWorker = self.Worker;
        self.Worker = class extends BaseWorker {
          constructor(...a) {
            super(...a);
            this.postMessage({ cmd: 'wllamaRpc', channels: argRpc.channels });
          }
        };
        if (Module.pthreadPoolSize) {
          Module.pthreadPoolSize += argRpc.channels.length;
        }
      }
      Module.preRun = () => {
        if (argUseAsyncFile) {
          Module.ENV['USE_ASYNC_FILE'] = '1';
        }
        Object.assign(Module.ENV, argRpc?.env ?? {});
      };
      Module.onRuntimeInitialized = () => {
        // async call once module is ready
        // init FS
        patchHeapFS();
        // init cwrap
        const pointer = 'number';
        // TODO: note sure why emscripten cannot bind if there is only 1 argument
        wllamaMalloc = callWrapper('wllama_malloc', pointer, [
          'number',
          pointer,
        ]);
        wllamaStart = callWrapper('wllama_start', 'string', [], true);
        wllamaAction = callWrapper(
          'wllama_action',
          pointer,
          ['string', pointer],
          true
        );
        wllamaExit = callWrapper('wllama_exit', 'string', []);
        wllamaDebug = callWrapper('wllama_debug', 'string', []);
        wllamaRpcServe = Module.cwrap(
          'wllama_rpc_serve',
          null,
          ['number', 'number'],
          { async: true }
        );
        msg({ callbackId, result: null });
      };
      wModuleInit();
    } catch (err) {
      handleError(err);
    }
    return;
  }

  if (verb === 'fs.alloc') {
    const argFilename = args[0];
    const argSize = args[1];
    const argAllocBuffer = args[2];
    if (args[3]) {
      opfsFiles[argFilename] = {
        path: args[3],
        size: argSize,
        access: null,
        failed: false,
      };
    }
    try {
      // create blank file
      const emptyBuffer = new ArrayBuffer(0);
      Module['FS_createDataFile'](
        '/models',
        argFilename,
        emptyBuffer,
        true,
        true,
        true
      );
      // alloc data on heap
      const fileId = heapfsAlloc(argFilename, argSize, argAllocBuffer);
      msg({ callbackId, result: { fileId } });
    } catch (err) {
      handleError(err);
    }
    return;
  }

  if (verb === 'fs.write') {
    const argFileId = args[0];
    const argBuffer = args[1];
    const argOffset = args[2];
    try {
      const writtenBytes = heapfsWrite(argFileId, argBuffer, argOffset);
      msg({ callbackId, result: { writtenBytes } });
    } catch (err) {
      handleError(err);
    }
    return;
  }

  // rpc worker: serve the CPU backend to the main wasm, this call never returns
  if (verb === 'rpc.serve') {
    const [port, nThreads] = args;
    msg({ callbackId, result: null });
    wllamaRpcServe(port, nThreads).catch((err) => {
      rpcFailAll();
      handleError(err);
    });
    return;
  }

  if (verb === 'wllama.start') {
    await runWasmCall(callbackId, async () => {
      try {
        const result = await wllamaStart();
        msg({ callbackId, result });
      } catch (err) {
        handleError(err);
      }
    });
    return;
  }

  if (verb === 'wllama.action') {
    await runWasmCall(callbackId, () => runAction(e.data));
    return;
  }

  if (verb === 'wllama.exit') {
    await runWasmCall(callbackId, async () => {
      try {
        const result = await wllamaExit();
        msg({ callbackId, result });
      } catch (err) {
        handleError(err);
      }
    });
    return;
  }

  if (verb === 'wllama.debug') {
    await runWasmCall(callbackId, async () => {
      try {
        const result = await wllamaDebug();
        msg({ callbackId, result });
      } catch (err) {
        handleError(err);
      }
    });
    return;
  }
};
`,Zt=`let accessHandle;
let fileHandler;
let writePos = 0;
let abortController = new AbortController();

// keep the first \`offset\` bytes, the next writes go after them
async function openFile(filename, offset = 0) {
  const opfsRoot = await navigator.storage.getDirectory();
  const cacheDir = await opfsRoot.getDirectoryHandle('cache', { create: true });
  fileHandler = await cacheDir.getFileHandle(filename, { create: true });
  accessHandle = await fileHandler.createSyncAccessHandle();
  accessHandle.truncate(offset);
  writePos = offset;
}

async function writeFile(buf) {
  await writeFileAt(buf, writePos);
  writePos += buf.byteLength;
}

async function writeFileAt(buf, pos) {
  let n;
  try {
    n = accessHandle.write(buf, { at: pos });
  } catch (e) {
    // iOS Safari can close the handle in the middle of a download, open a new one and try once more
    if (e?.name !== 'InvalidStateError') throw e;
    accessHandle = await fileHandler.createSyncAccessHandle();
    n = accessHandle.write(buf, { at: pos });
  }
  // Chrome stops a file at 2000MB in an incognito window, the write returns a wrong count instead of throwing
  if (n !== buf.byteLength) {
    throw new DOMException(
      \`Cannot write past \${pos} bytes, the storage is full\`,
      'QuotaExceededError'
    );
  }
}

async function closeFile() {
  accessHandle.flush();
  accessHandle.close();
}

async function writeTextFile(filename, str) {
  await openFile(filename);
  await writeFile(new TextEncoder().encode(str));
  await closeFile();
}

const throttled = (func, delay) => {
  let lastRun = 0;
  return (...args) => {
    const now = Date.now();
    if (now - lastRun > delay) {
      lastRun = now;
      func.apply(null, args);
    }
  };
};

const assertNonNull = (val) => {
  if (val === null || val === undefined) {
    throw new Error('OPFS Worker: Assertion failed');
  }
};

// respond to main thread
const resOK = () => postMessage({ ok: true });
const resProgress = (loaded, total) =>
  postMessage({ progress: { loaded, total } });
const resErr = (err) => postMessage({ err });

onmessage = async (e) => {
  try {
    if (!e.data) return;

    /**
     * @param {Object} e.data
     *
     * Fine-control FS actions:
     * - { action: 'open', filename: 'string', offset: number }
     * - { action: 'write', buf: ArrayBuffer }
     * - { action: 'close' }
     *
     * Simple write API:
     * - { action: 'write-simple', filename: 'string', buf: ArrayBuffer }
     *
     * Download API:
     * - { action: 'download', url: 'string', filename: 'string', options: Object, metadataFileName: 'string' }
     * - { action: 'download-abort' }
     */
    const {
      action,
      filename,
      buf,
      url,
      options,
      metadataFileName,
      metadataAdditional,
    } = e.data;

    if (action === 'open') {
      assertNonNull(filename);
      await openFile(filename, e.data.offset ?? 0);
      return resOK();
    } else if (action === 'write') {
      assertNonNull(buf);
      await writeFile(buf);
      return resOK();
    } else if (action === 'write-at') {
      assertNonNull(buf);
      await writeFileAt(buf, e.data.pos);
      return resOK();
    } else if (action === 'close') {
      await closeFile();
      return resOK();
    } else if (action === 'write-simple') {
      assertNonNull(filename);
      assertNonNull(buf);
      await openFile(filename);
      await writeFile(buf);
      await closeFile();
      return resOK();
    } else if (action === 'download') {
      assertNonNull(url);
      assertNonNull(filename);
      assertNonNull(metadataFileName);
      assertNonNull(options);
      assertNonNull(options.aborted);
      abortController = new AbortController();
      if (options.aborted) abortController.abort();
      const response = await fetch(url, {
        ...options,
        signal: abortController.signal,
      });
      const contentLength = response.headers.get('content-length');
      const etag = (response.headers.get('etag') || '').replace(
        /[^A-Za-z0-9]/g,
        ''
      );
      const total = parseInt(contentLength, 10);
      const reader = response.body.getReader();
      await openFile(filename);
      let loaded = 0;
      const throttledProgress = throttled(resProgress, 100);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        loaded += value.byteLength;
        await writeFile(value);
        throttledProgress(loaded, total);
      }
      resProgress(total, total); // 100% done
      await closeFile();
      // make sure this is in-sync with CacheEntryMetadata
      await writeTextFile(
        metadataFileName,
        JSON.stringify({
          originalURL: url,
          originalSize: total,
          etag,
          ...metadataAdditional,
        })
      );
      return resOK();
    } else if (action === 'download-abort') {
      if (abortController) {
        abortController.abort();
      }
      return;
    }

    throw new Error('OPFS Worker: Invalid action', e.data);
  } catch (err) {
    return resErr(err);
  }
};
`,en=`// Firefox resolves WebGPU promises (onSubmittedWorkDone, mapAsync) only on a 100 ms timer: https://bugzilla.mozilla.org/show_bug.cgi?id=1870699
// A read back of a WebGPU canvas makes Firefox poll the device at once, and the poll also resolves our pending promises.
// So after each wait starts, we draw a 1x1 WebGPU canvas into a 2D canvas. See "Patches" in README-dev.md
(() => {
  if (
    typeof GPUAdapter === 'undefined' ||
    !/Firefox\\//.test(navigator.userAgent)
  ) {
    return;
  }

  let device = null;
  let gpuCanvas = null;
  let gpuCtx = null;
  let ctx2d = null;

  const requestDevice = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (...args) {
    device = await requestDevice.apply(this, args);
    return device;
  };

  const poll = () => {
    if (!device) {
      return;
    }
    try {
      if (!gpuCanvas) {
        gpuCanvas = new OffscreenCanvas(1, 1);
        gpuCtx = gpuCanvas.getContext('webgpu');
        gpuCtx.configure({
          device,
          format: navigator.gpu.getPreferredCanvasFormat(),
          alphaMode: 'opaque',
        });
        ctx2d = new OffscreenCanvas(1, 1).getContext('2d');
      }
      // without new work on the canvas, Firefox gives the last frame and does not poll
      const encoder = device.createCommandEncoder();
      encoder
        .beginRenderPass({
          colorAttachments: [
            {
              view: gpuCtx.getCurrentTexture().createView(),
              loadOp: 'clear',
              storeOp: 'store',
            },
          ],
        })
        .end();
      device.queue.submit([encoder.finish()]);
      ctx2d.drawImage(gpuCanvas, 0, 0);
    } catch (e) {
      // stop polling, the waits use the 100 ms timer again
      console.warn('wllama: WebGPU poll patch disabled:', e);
      device = null;
    }
  };

  const onSubmittedWorkDone = GPUQueue.prototype.onSubmittedWorkDone;
  GPUQueue.prototype.onSubmittedWorkDone = function (...args) {
    const promise = onSubmittedWorkDone.apply(this, args);
    poll();
    return promise;
  };

  const mapAsync = GPUBuffer.prototype.mapAsync;
  GPUBuffer.prototype.mapAsync = function (...args) {
    const promise = mapAsync.apply(this, args);
    poll();
    return promise;
  };
})();
`,Ue=`// transport for ggml-rpc between wasm instances, see cpp/wllama-rpc-transport.cpp
// this code runs in the main worker and in the pthread workers: on the client, ggml-rpc does its I/O in its own thread

// a channel links the client wasm to one server wasm, see cpp/wllama-rpc-transport.cpp
// int32 header: connection id, closed connection id, head and tail of the client->server and server->client rings,
// accepted connection id, and a flag set when the server is gone
const RPC_CONN = 0;
const RPC_CLOSED = 1;
const RPC_RING_IDX = [2, 3, 4, 5];
const RPC_ACCEPTED = 6;
const RPC_FAILED = 7;
const RPC_HEADER_BYTES = 64;
const RPC_WAIT_MS = 100;
const rpcChannels = {}; // port -> channel

// main worker: Module.wasmMemory; pthread worker: the emscripten global wasmMemory
const rpcHeapU8 = () =>
  new Uint8Array(
    (typeof wasmMemory !== 'undefined' ? wasmMemory : Module.wasmMemory).buffer
  );

const rpcSetChannels = (channels) => {
  for (const { port, sab, role } of channels) {
    const cap = (sab.byteLength - RPC_HEADER_BYTES) / 2; // power of 2
    const c2s = {
      head: 2,
      tail: 3,
      data: new Uint8Array(sab, RPC_HEADER_BYTES, cap),
    };
    const s2c = {
      head: 4,
      tail: 5,
      data: new Uint8Array(sab, RPC_HEADER_BYTES + cap, cap),
    };
    rpcChannels[port] = {
      hdr: new Int32Array(sab, 0, RPC_HEADER_BYTES / 4),
      cap,
      tx: role === 'client' ? c2s : s2c,
      rx: role === 'client' ? s2c : c2s,
      served: 0,
    };
  }
};

const rpcIsOpen = (ch, conn) =>
  Atomics.load(ch.hdr, RPC_CONN) === conn &&
  Atomics.load(ch.hdr, RPC_CLOSED) !== conn &&
  Atomics.load(ch.hdr, RPC_FAILED) === 0;

const rpcWakeAll = (hdr) => {
  for (const i of [RPC_CONN, ...RPC_RING_IDX, RPC_ACCEPTED]) {
    Atomics.notify(hdr, i);
  }
};

const _wllama_rpc_has = (port) => (rpcChannels[port] ? 1 : 0);

// server: wait for the next connection from the client
// the previous connection is done here, so the rings are reset here and not by the client:
// otherwise the server could still read the new connection's data for the previous one
const _wllama_rpc_accept = (port) => {
  const ch = rpcChannels[port];
  if (!ch) return 0;
  while (true) {
    const conn = Atomics.load(ch.hdr, RPC_CONN);
    if (conn > ch.served) {
      ch.served = conn;
      for (const i of RPC_RING_IDX) Atomics.store(ch.hdr, i, 0);
      Atomics.store(ch.hdr, RPC_ACCEPTED, conn);
      Atomics.notify(ch.hdr, RPC_ACCEPTED);
      return conn;
    }
    Atomics.wait(ch.hdr, RPC_CONN, conn, RPC_WAIT_MS);
  }
};

// client: start a new connection, and wait for the server to accept it (it resets the rings)
const _wllama_rpc_connect = (port) => {
  const ch = rpcChannels[port];
  if (!ch) return 0;
  const conn = Atomics.add(ch.hdr, RPC_CONN, 1) + 1;
  // the server can be waiting for data of the previous connection
  rpcWakeAll(ch.hdr);
  while (true) {
    if (Atomics.load(ch.hdr, RPC_FAILED) !== 0) return 0;
    const accepted = Atomics.load(ch.hdr, RPC_ACCEPTED);
    // a newer connection was accepted: this one is already closed
    if (accepted >= conn) return accepted === conn ? conn : 0;
    Atomics.wait(ch.hdr, RPC_ACCEPTED, accepted, RPC_WAIT_MS);
  }
};

// head and tail count bytes and wrap at 2^31, (head - tail) | 0 is still the used size
const _wllama_rpc_send = (port, conn, ptr, size) => {
  const ch = rpcChannels[port];
  const { hdr, cap, tx } = ch;
  let done = 0;
  while (done < size) {
    if (!rpcIsOpen(ch, conn)) return 0;
    const head = Atomics.load(hdr, tx.head);
    const tail = Atomics.load(hdr, tx.tail);
    const free = cap - ((head - tail) | 0);
    if (free === 0) {
      Atomics.wait(hdr, tx.tail, tail, RPC_WAIT_MS);
      continue;
    }
    const pos = head & (cap - 1);
    const n = Math.min(free, size - done, cap - pos);
    tx.data.set(rpcHeapU8().subarray(ptr + done, ptr + done + n), pos);
    Atomics.store(hdr, tx.head, (head + n) | 0);
    Atomics.notify(hdr, tx.head);
    done += n;
  }
  return 1;
};

const _wllama_rpc_recv = (port, conn, ptr, size) => {
  const ch = rpcChannels[port];
  const { hdr, cap, rx } = ch;
  let done = 0;
  while (done < size) {
    const head = Atomics.load(hdr, rx.head);
    const tail = Atomics.load(hdr, rx.tail);
    const used = (head - tail) | 0;
    if (used === 0) {
      if (!rpcIsOpen(ch, conn)) return 0;
      Atomics.wait(hdr, rx.head, head, RPC_WAIT_MS);
      continue;
    }
    const pos = tail & (cap - 1);
    const n = Math.min(used, size - done, cap - pos);
    rpcHeapU8().set(rx.data.subarray(pos, pos + n), ptr + done);
    Atomics.store(hdr, rx.tail, (tail + n) | 0);
    Atomics.notify(hdr, rx.tail);
    done += n;
  }
  return 1;
};

const _wllama_rpc_close = (port, conn) => {
  const ch = rpcChannels[port];
  if (!ch) return;
  Atomics.store(ch.hdr, RPC_CLOSED, conn);
  rpcWakeAll(ch.hdr);
};

// server: the wasm failed, so the client fails its pending and next calls instead of waiting forever
const rpcFailAll = () => {
  for (const ch of Object.values(rpcChannels)) {
    Atomics.store(ch.hdr, RPC_FAILED, 1);
    rpcWakeAll(ch.hdr);
  }
};

// pthread workers get the channels as their first message, see the Worker wrapper in llama-cpp.js
self.addEventListener('message', (e) => {
  if (e.data?.cmd === 'wllamaRpc') {
    rpcSetChannels(e.data.channels);
    e.stopImmediatePropagation();
  }
});
`,dt=new WeakMap,tn=t=>dt.get(t),nn=class{isSupported(){var t;return typeof navigator<"u"&&"storage"in navigator&&!!((t=navigator.storage)!=null&&t.getDirectory)}read(t){return d(this,null,function*(){try{const n=yield(yield(yield te()).getFileHandle(t)).getFile();return dt.set(n,[ut,t]),n}catch{return null}})}write(t,e,r,n=0){return d(this,null,function*(){const s=yield Le(t,n),a=e.getReader();try{for(;;){const{done:l,value:o}=yield a.read();if(l)break;yield s.write(o)}}finally{yield s.close()}})}canWriteAt(){return!0}openWriter(t,e){return d(this,null,function*(){const r=yield Le(t,e);let n=Promise.resolve();const s=a=>n=n.then(a,a);return{write:(a,l)=>s(()=>r.writeAt(a,l)),close:()=>s(()=>r.close())}})}getSize(t){return d(this,null,function*(){try{return(yield(yield(yield te()).getFileHandle(t)).getFile()).size}catch{return-1}})}list(){return d(this,null,function*(){const t=yield te(),e=[];try{for(var r=Ve(t.entries()),n,s,a;n=!(s=yield r.next()).done;n=!1){const[l,o]=s.value;if(o.kind==="file"){const c=yield o.getFile();e.push({key:l,size:c.size})}}}catch(l){a=[l]}finally{try{n&&(s=r.return)&&(yield s.call(r))}finally{if(a)throw a[0]}}return e})}delete(t){return d(this,null,function*(){try{yield(yield te()).removeEntry(t)}catch(e){if((e==null?void 0:e.name)!=="NotFoundError")throw e}})}},ut="cache";function te(){return d(this,null,function*(){return(yield navigator.storage.getDirectory()).getDirectoryHandle(ut,{create:!0})})}function Le(t,e){return d(this,null,function*(){const r=ct(Zt);let n,s;r.onmessage=l=>{l.data.ok?n(null):l.data.err&&s(l.data.err)},r.onerror=l=>{var o;return s==null?void 0:s((o=l.message)!=null?o:l)};const a=l=>new Promise((o,c)=>{n=o,s=c,r.postMessage(l,it()?void 0:{transfer:"buf"in l&&l.buf?[l.buf.buffer]:[]})});return yield a({action:"open",filename:t,offset:e}),{write:l=>a({action:"write",buf:l}),writeAt:(l,o)=>a({action:"write-at",buf:o,pos:l}),close:()=>d(this,null,function*(){yield a({action:"close"}),r.terminate()})}})}var rn="fs.read_req",De="wllama_js",sn=`
if (!WebAssembly.Suspending) {
  // JSPI not available - stubs that keep the import/export tables valid.
  // Suspending wraps imports: identity is fine since async imports won't be called.
  WebAssembly.Suspending = function (fn) {
    // console.log(fn.toString());
    return fn;
  };
  // promising wraps exports: must return a Promise so ccall's ret.then() works.
  WebAssembly.promising = function (fn) {
    return function (...args) {
      try {
        return Promise.resolve(fn(...args));
      } catch (e) {
        return Promise.reject(e);
      }
    };
  };
}
`,ue=class{constructor(t,e,r,n){m(this,"resources"),m(this,"logger"),m(this,"suppressNativeLog"),m(this,"taskQueue",[]),m(this,"taskId",1),m(this,"resultQueue",[]),m(this,"busy",!1),m(this,"exited",!1),m(this,"exitCtrl",new AbortController),m(this,"worker"),m(this,"multiThread"),m(this,"nbThread"),m(this,"useAsyncFile"),m(this,"fileBlobs",new Map),this.resources=t,this.nbThread=e,this.multiThread=e>0,this.logger=n,this.suppressNativeLog=r,this.useAsyncFile=re(t.compat)}compileWasm(){return d(this,null,function*(){const t=this.resources.wasmPath,e=()=>fetch(t,{credentials:"same-origin",signal:this.exitCtrl.signal});if(typeof WebAssembly.compileStreaming=="function")try{return yield WebAssembly.compileStreaming(e())}catch(n){this.throwIfExited(),this.logger.warn(`wasm streaming compile failed: ${n}; falling back to ArrayBuffer instantiation`)}const r=yield e();if(!r.ok)throw new Error(`Failed to fetch wasm from ${t}`);return yield WebAssembly.compile(yield r.arrayBuffer())})}getModuleCode(t){return d(this,null,function*(){let e;if(this.resources.jsPath)if(this.resources.jsPath.code)e=this.resources.jsPath.code;else if(le(this.resources.jsPath)){const r=yield fetch(this.resources.jsPath,{signal:this.exitCtrl.signal});if(!r.ok)throw new Error(`Failed to fetch worker code from ${this.resources.jsPath}`);e=yield r.text()}else throw new Error("No JS code provided for worker");else return this.getEmbeddedModuleCode(t);return e.includes("var Module")?e:(this.logger.warn('The worker JS has no emscripten code, using the JS embedded in the wasm file. The "worker" option of setCompat() is no longer needed.'),this.getEmbeddedModuleCode(t))})}getEmbeddedModuleCode(t){const e=WebAssembly.Module.customSections(t,De);if(e.length===0)throw new Error(`The wasm file "${this.resources.wasmPath}" does not contain the JS code ("${De}" section). Make sure the wasm file comes from the same version of wllama.`);return new TextDecoder().decode(e[0])}throwIfExited(){if(this.exited)throw new p("The model was unloaded","model_not_loaded")}moduleInit(t,e){return d(this,null,function*(){let r,n;try{r=yield this.compileWasm(),n=sn+(yield this.getModuleCode(r))}catch(i){throw this.throwIfExited(),i}this.throwIfExited(),this.resources.noWebGPU&&(n='try{Object.defineProperty(WorkerNavigator.prototype,"gpu",{get:()=>({requestAdapter:async()=>null})});}catch(e){}'+n);let s=n.replace("var Module","var ___Module");const a={pathConfig:{"wllama.wasm":this.resources.wasmPath},nbThread:this.nbThread,compat:this.resources.compat},l=[`const RUN_OPTIONS = ${JSON.stringify(a)};`,en,`function wModuleInit() { ${s}; return Module; }`,Ue,Xt].join(`;

`);this.worker=ct(l),this.worker.onmessage=this.onRecvMsg.bind(this),this.worker.onerror=this.logger.error;const o=yield this.pushTask({verb:"module.init",args:[new Blob([Ue,`;
`,n],{type:"text/javascript"}),this.useAsyncFile,r,e],callbackId:this.taskId++}),c=[];for(const i of t){const f=!this.useAsyncFile,g=yield this.fileAlloc(i.name,i.blob.size,f,this.useAsyncFile?tn(i.blob):void 0);c.push(N({id:g},i)),this.useAsyncFile&&this.fileBlobs.set(i.name,i.blob)}return this.useAsyncFile||(yield Promise.all(c.map(i=>this.fileWrite(i.id,i.blob)))),o})}wllamaStart(){return d(this,null,function*(){const t=yield this.pushTask({verb:"wllama.start",args:[],callbackId:this.taskId++});return this.parseResult(t)})}wllamaAction(t,e){return d(this,null,function*(){const r=zt(e),n=yield this.pushTask({verb:"wllama.action",args:[t,r],callbackId:this.taskId++}),s=Wt(n);if(s._name==="erro_evt")throw new p(s.message,"inference_error");return s})}wllamaExit(){return d(this,null,function*(){this.worker&&this.worker.terminate(),this.exited=!0,this.exitCtrl.abort(),this.rejectAll(new p("The model was unloaded","model_not_loaded"))})}rpcServe(t,e){return d(this,null,function*(){yield this.pushTask({verb:"rpc.serve",args:[t,e],callbackId:this.taskId++})})}wllamaDebug(){return d(this,null,function*(){const t=yield this.pushTask({verb:"wllama.debug",args:[],callbackId:this.taskId++});return JSON.parse(t)})}fileAlloc(t,e,r,n){return d(this,null,function*(){return(yield this.pushTask({verb:"fs.alloc",args:[t,e,r,n],callbackId:this.taskId++})).fileId})}fileWrite(t,e){return d(this,null,function*(){const r=e.stream().getReader();let n=0;for(;;){const{done:s,value:a}=yield r.read();if(s)break;const l=a.byteLength;yield this.pushTask({verb:"fs.write",args:[t,a,n],callbackId:this.taskId++},[a.buffer]),n+=l}})}fileReadResponse(t,e,r){return d(this,null,function*(){var n;try{const s=this.fileBlobs.get(t);if(!s)throw new Error(`blob not found for name="${t}"`);const l=yield s.slice(e,e+r).arrayBuffer();this.worker.postMessage({verb:"fs.read_res",args:[l]},{transfer:[l]})}catch(s){this.logger.error("fileReadResponse failed, terminating worker:",s),(n=this.worker)==null||n.terminate(),this.worker=void 0,this.abort(`File read failed: ${s}`,s.stack||"")}})}parseResult(t){const e=JSON.parse(t);if(e&&e.error)throw new Ge("Unknown error, please see console.log","");return e}pushTask(t,e){return new Promise((r,n)=>{if(this.exited){n(new p("The model was unloaded","model_not_loaded"));return}this.taskQueue.push({resolve:r,reject:n,param:t,buffers:e}),this.runTaskLoop()})}runTaskLoop(){return d(this,null,function*(){var t;if(!this.busy){for(this.busy=!0;;){const e=this.taskQueue.shift();if(!e)break;this.resultQueue.push(e),this.worker.postMessage(e.param,it()?void 0:{transfer:(t=e.buffers)!=null?t:[]})}this.busy=!1}})}onRecvMsg(t){if(!t.data)return;const{verb:e,args:r}=t.data;if(e&&e.startsWith("console.")){if(this.suppressNativeLog)return;e.endsWith("debug")&&this.logger.debug(...r),e.endsWith("log")&&this.logger.log(...r),e.endsWith("warn")&&this.logger.warn(...r),e.endsWith("error")&&this.logger.error(...r);return}else if(e==="signal.abort"){const[l,o,c,i]=r;i&&this.logger.error(i);let f="",g=String(o).replace("Build with -sASSERTIONS for more info.","");l==="abort"?(g=`(ABORT) ${g}`,f=c.replace(/\|/g,`
`)):l==="exception"&&(f=c),this.logger.error(`Stack trace (${l}):
`+f),this.abort(g,f);return}if(e===rn){const[l,o,c]=r;this.fileReadResponse(l,o,c).catch(()=>{});return}const{callbackId:n,result:s,err:a}=t.data;if(n){const l=this.resultQueue.findIndex(o=>o.param.callbackId===n);if(l!==-1){const o=this.resultQueue.splice(l,1)[0];a?o.reject(a):o.resolve(s)}else this.logger.error(`Cannot find waiting task with callbackId = ${n}`)}}abort(t,e){this.rejectAll(new Ge(t.length==0?"(unknown error)":t,e))}rejectAll(t){for(;this.resultQueue.length>0;){const e=this.resultQueue.pop();if(!e)break;e.reject(t)}for(;this.taskQueue.length>0;){const e=this.taskQueue.pop();if(!e)break;e.reject(t)}}},be="https://huggingface.co",an=["Q4_K_M","Q8_0"];function ln(t,e){return d(this,null,function*(){var r;const n=`${be}/api/models/${t}/tree/main?recursive=true`,s={Accept:"application/json"};e&&(s.Authorization=`Bearer ${e}`);const a=yield fetch(n,{headers:s});if(!a.ok){let l=a.statusText;try{l=(r=(yield a.json()).error)!=null?r:l}catch{}throw new Error(`HF API error (${a.status}): ${l}`)}return a.json()})}function he(t,e){const r=e.match(/^(.+)-(\d{5})-of-(\d{5})\.gguf$/i);if(!r)return e;const n=`${r[1]}-00001-of-${r[3]}.gguf`;return t.some(s=>s.path===n)?n:e}function qe(t,e,r){const n=t.filter(s=>{if(s.type!=="file"||!s.path.toLowerCase().endsWith(".gguf"))return!1;const a=s.path.toLowerCase().includes("mmproj");return r?a:!a});if(n.length===0)return null;if(e){const s=e.toUpperCase(),a=n.find(l=>l.path.toUpperCase().includes(s));return a?he(n,a.path):null}for(const s of an){const a=n.find(l=>l.path.toUpperCase().includes(s));if(a)return he(n,a.path)}return he(n,n[0].path)}function on(t){return d(this,null,function*(){const{repo:e,file:r,quant:n,mmprojFile:s,mmprojQuant:a,hfToken:l}=t,o=yield ln(e,l),c=r??qe(o,n,!1);if(!c)throw new Error(`No GGUF file found in repo "${e}"`);const i={url:`${be}/${e}/resolve/main/${c}`};if(s||a!==void 0){const f=s??qe(o,a,!0);f&&(i.mmprojUrl=`${be}/${e}/resolve/main/${f}`)}if(l){const f=new URLSearchParams({token:l});i.url+=`?${f}`,i.mmprojUrl&&(i.mmprojUrl+=`?${f}`)}return i})}function cn(t,e){return d(this,null,function*(){if(!t.includes("/resolve/"))return;const r=t.replace("/resolve/","/raw/");try{const s=(yield fetch(r,{headers:e}).then(a=>a.text())).match(/^oid sha256:([0-9a-f]{64})$/m);return s?s[1]:void 0}catch{return}})}function fe(t){return{algorithm:"SHA-256",value:t}}var dn=class{isSupported(){var t;return typeof navigator<"u"&&typeof((t=navigator.crossOriginStorage)==null?void 0:t.getFileHandle)=="function"}read(t){return d(this,null,function*(){try{return(yield navigator.crossOriginStorage.getFileHandle(fe(t))).getFile()}catch{return null}})}write(t,e){return d(this,null,function*(){const n=yield(yield navigator.crossOriginStorage.getFileHandle(fe(t),{create:!0,origins:"*"})).createWritable(),s=e.getReader();try{for(;;){const{done:a,value:l}=yield s.read();if(a)break;yield n.write(l)}}finally{yield n.close()}})}getSize(t){return d(this,null,function*(){try{return(yield(yield navigator.crossOriginStorage.getFileHandle(fe(t))).getFile()).size}catch{return-1}})}list(){return d(this,null,function*(){throw new Error("not implemented")})}delete(t){return d(this,null,function*(){throw new Error("not implemented")})}},un=class{constructor(){m(this,"cos",new dn),m(this,"priv",new nn)}isSupported(){return this.priv.isSupported()}read(t,e){return d(this,null,function*(){if(e!=null&&e.sha256&&this.cos.isSupported()){const r=yield this.cos.read(e.sha256);if(r)return r}return this.priv.read(t)})}write(t,e,r,n=0){return d(this,null,function*(){if(r!=null&&r.sha256&&this.cos.isSupported()){if(n>0)throw new Error("COS backend cannot write at an offset");yield this.cos.write(r.sha256,e)}else yield this.priv.write(t,e,void 0,n)})}canWriteAt(t){return!(t!=null&&t.sha256&&this.cos.isSupported())}openWriter(t,e,r){if(!this.canWriteAt(r))throw new Error("COS backend cannot write at an offset");return this.priv.openWriter(t,e)}getSize(t,e){return d(this,null,function*(){if(e!=null&&e.sha256&&this.cos.isSupported()){const r=yield this.cos.getSize(e.sha256);if(r!==-1)return r}return this.priv.getSize(t)})}list(){return d(this,null,function*(){return this.priv.list()})}delete(t){return d(this,null,function*(){return this.priv.delete(t)})}},H="__metadata__",X="__partial__",hn=5,fn=4,me={partsMinSize:64*1024*1024,partSize:32*1024*1024,savePrefixEvery:256*1024*1024},mn="polyfill_for_older_version";function pe(t){if(t&&t.sha256)return{sha256:t.sha256}}var pn=class{constructor(t=[new un]){m(this,"sb");for(const e of t)if(e.isSupported()){this.sb=e;return}throw new Error("No supported storage backend found")}getNameFromURL(t){return d(this,null,function*(){return ge(t,"")})}write(t,e,r){return d(this,null,function*(){yield this.sb.write(t,e),yield this.writeMetadata(t,r)})}download(t){return d(this,arguments,function*(e,r={}){var n,s,a,l,o,c,i,f,g,y,h,u,A,k,_,w;const R=yield ge(e,""),I=yield cn(e,(n=r.headers)!=null?n:{}),U=I?{sha256:I}:void 0,B=(l=(a=(s=this.sb).canWriteAt)==null?void 0:a.call(s,U))!=null?l:!1;let E=0,O="";const G=yield this.sb.getSize(R,U);if(G!==-1){const x=yield this.readMetadata(R);if((x==null?void 0:x.originalURL)===e&&x.originalSize===G){const D=N(N({},x),(o=r.metadataAdditional)!=null?o:{});JSON.stringify(D)!==JSON.stringify(x)&&(yield this.writeMetadata(R,D));return}const v=x?null:yield this.readMetadata(`${X}${R}`),Y=Math.min((c=v==null?void 0:v.contiguous)!=null?c:G,G);if(B&&(v==null?void 0:v.originalURL)===e&&je(v.etag)&&Y<v.originalSize)E=Y,O=v.etag;else{const D=yield fetch(e,N({method:"HEAD"},r.headers?{headers:r.headers}:{})),$=parseInt((i=D.headers.get("content-length"))!=null?i:"0",10),ee=ze(D.headers.get("etag")),oe=(v==null?void 0:v.contiguous)===void 0||v.contiguous===$;if($>0&&$===G&&oe){yield this.writeMetadata(R,N({originalURL:e,originalSize:$,etag:ee,sha256:I},(f=r.metadataAdditional)!=null?f:{}));return}yield this.sb.delete(R),yield this.sb.delete(`${H}${R}`)}}const W=(g=r.retries)!=null?g:hn,z=r.progressCallback;let F=0,M=0,C=0,j=E,L=E>0,T=E,S=B;const b=We(r.headers);for(;;){let x=!1;try{const v=yield fetch(e,N({headers:N(N({},b),E>0||S?{Range:`bytes=${E}-`}:{})},r.signal?{signal:r.signal}:{}));if(v.status===416&&E>0){E=0,L=!1;continue}if(!v.ok||!v.body)throw new Oe(`Failed to fetch ${e}: HTTP ${v.status}`);const Y=(y=v.headers.get("etag"))!=null?y:"",D=_e(v);if(E>0){if(!(v.status===206&&Y===O&&(D==null?void 0:D.start)===E)&&(E=0,L=!1,v.status===206)){yield v.body.cancel();continue}}else if(v.status===206&&!D){if(yield v.body.cancel(),!S)throw new Error(`A partial response that cannot be checked: ${e}`);S=!1;continue}else if(v.status===206&&D&&D.start!==0)throw yield v.body.cancel(),new Error(`Wrong range from the server: ${e}`);O=Y,F=v.status===206?(h=D==null?void 0:D.total)!=null?h:0:parseInt((u=v.headers.get("content-length"))!=null?u:"0",10),L=B&&je(O)&&F>0,L&&E===0&&(yield this.sb.delete(R),yield this.writeMetadata(`${X}${R}`,{originalURL:e,originalSize:F,etag:O})),M=E;const $=(A=r.connections)!=null?A:fn;if(L&&v.status===206&&$>1&&F-E>=me.partsMinSize&&this.sb.openWriter){let V=0;if(yield this.downloadParts({url:e,fileKey:R,hint:U,response:v,offset:E,total:F,etag:O,connections:$,options:r,onBytes:K=>{M+=K;const Q=Date.now();z&&Q-V>100&&(V=Q,z({loaded:M,total:F}))},onPrefix:K=>T=K}),z==null||z({loaded:M,total:F}),M<F)throw new Error(`Incomplete download: ${M} of ${F} bytes`);break}let ee=0;const oe=new TransformStream({transform(V,K){if(M+=V.byteLength,z){const Q=Date.now();Q-ee>100&&(ee=Q,z({loaded:M,total:F}))}K.enqueue(V)},flush(){z==null||z({loaded:M,total:F||M})}});if(x=!0,yield this.sb.write(R,v.body.pipeThrough(oe),U,E),F>0&&M<F)throw new Error(`Incomplete download: ${M} of ${F} bytes`);break}catch(v){if(v instanceof Oe||((k=r.signal)==null?void 0:k.aborted)||(v==null?void 0:v.name)==="QuotaExceededError"||(v==null?void 0:v.name)==="NoModificationAllowedError")throw v;const D=L?yield this.sb.getSize(R,U):0,$=Math.min(D,x?M:T);if(T=$,$>j?(C=0,j=$):C++,W===0||C>W)throw v;E=Math.max($,0),C>0&&(yield $t(1e3*vt(2,C-1)),(_=r.signal)==null||_.throwIfAborted())}}const P=N({originalURL:e,originalSize:F||M,etag:ze(O)},(w=r.metadataAdditional)!=null?w:{});I&&(P.sha256=I),yield this.writeMetadata(R,P),yield this.sb.delete(`${H}${X}${R}`)})}downloadParts(t){return d(this,null,function*(){var e,r,n,s;const{url:a,fileKey:l,offset:o,total:c,etag:i}=t,f=me.partSize,g=Math.ceil((c-o)/f),y=M=>[o+M*f,Math.min(c,o+(M+1)*f)];let h=Promise.resolve();const u=M=>h=h.then(()=>this.writeMetadata(`${X}${l}`,{originalURL:a,originalSize:c,etag:i,contiguous:M}));yield u(o),t.onPrefix(o);const A=yield this.sb.openWriter(l,o,t.hint),k=new AbortController,_=()=>k.abort();(e=t.options.signal)==null||e.addEventListener("abort",_);const w=new Array(g).fill(!1);let R=0,I=o;const U=M=>d(this,null,function*(){for(w[M]=!0;R<g&&w[R];)R++;const C=Math.min(c,o+R*f);t.onPrefix(C),C-I>=me.savePrefixEvery&&(I=C,yield u(C))}),B=(M,C,j)=>d(this,null,function*(){const L=M.getReader(),T=()=>L.cancel().catch(()=>{});k.signal.addEventListener("abort",T);let S=C;try{for(;S<j;){const{done:b,value:P}=yield L.read();if(b&&k.signal.aborted)throw new DOMException("Aborted","AbortError");if(b)throw new Error(`Incomplete part: ${S} of ${j} bytes`);const x=Math.min(P.byteLength,j-S);yield A.write(S,P.subarray(0,x)),S+=x,t.onBytes(x)}}finally{k.signal.removeEventListener("abort",T),L.cancel().catch(()=>{})}});let E=1;const O=()=>d(this,null,function*(){for(var M,C,j,L;E<g;){const T=E++,[S,b]=y(T),P=yield fetch(a,{headers:q(N({},We(t.options.headers)),{Range:`bytes=${S}-${b-1}`}),signal:k.signal});if(P.status!==206||!P.body||((M=P.headers.get("etag"))!=null?M:"")!==i||((C=_e(P))==null?void 0:C.start)!==S||((j=_e(P))==null?void 0:j.total)!==c)throw(L=P.body)==null||L.cancel().catch(()=>{}),new Error(`The file changed on the server or the range is not supported: ${a}`);yield B(P.body,S,b),yield U(T)}}),W=[d(this,null,function*(){yield B(t.response.body,...y(0)),yield U(0),yield O()}),...Array.from({length:t.connections-1},O)].map(M=>M.catch(C=>{throw k.abort(),C})),z=yield Promise.allSettled(W);(r=t.options.signal)==null||r.removeEventListener("abort",_),yield A.close();const F=z.flatMap(M=>M.status==="rejected"?[M.reason]:[]);if(F.length>0)throw(n=t.options.signal)!=null&&n.aborted?t.options.signal.reason:(s=F.find(M=>(M==null?void 0:M.name)!=="AbortError"))!=null?s:F[0]})}open(t){return d(this,null,function*(){const e=pe(yield this.getMetadata(t)),r=yield this.sb.read(t,e);if(r)return r;const n=yield ge(t,""),s=pe(yield this.getMetadata(n));return this.sb.read(n,s)})}getSize(t){return d(this,null,function*(){const e=pe(yield this.getMetadata(t));return this.sb.getSize(t,e)})}getMetadata(t){return d(this,null,function*(){const e=yield this.readMetadata(t);if(e)return e;const r=yield this.sb.getSize(t);return r>0?{etag:mn,originalSize:r,originalURL:""}:null})}readMetadata(t){return d(this,null,function*(){const e=yield this.sb.read(`${H}${t}`);if(!e)return null;try{return yield new Response(e).json()}catch{return null}})}list(){return d(this,null,function*(){const t=yield this.sb.list(),e={};for(const{key:n}of t)if(n.startsWith(H)){const s=yield this.sb.read(n);if(s){const a=yield new Response(s).json().catch(()=>null);e[n.slice(H.length)]=a}}const r=[];for(const{key:n,size:s}of t)n.startsWith(H)||r.push({name:n,size:s,metadata:e[n]||{originalSize:s,originalURL:"",etag:""}});return r})}clear(){return d(this,null,function*(){yield this.deleteMany(()=>!0)})}delete(t){return d(this,null,function*(){const e=yield this.getNameFromURL(t);yield this.deleteMany(r=>r.name===t||r.name===e)})}deleteMany(t){return d(this,null,function*(){const e=yield this.list();for(const r of e)t(r)&&(yield this.sb.delete(r.name),yield this.sb.delete(`${H}${r.name}`),yield this.sb.delete(`${H}${X}${r.name}`))})}writeMetadata(t,e){return d(this,null,function*(){const r=new Blob([JSON.stringify(e)],{type:"text/plain"});yield this.sb.write(`${H}${t}`,r.stream())})}},ht=pn,Oe=class extends Error{};function We(t){return Object.fromEntries(Object.entries(t??{}).filter(([e])=>e.toLowerCase()!=="range"))}function ze(t){return(t||"").replace(/[^A-Za-z0-9]/g,"")}function je(t){return!!t&&!t.startsWith("W/")}function _e(t){var e;const r=/^bytes (\d+)-\d+\/(\d+|\*)$/.exec((e=t.headers.get("content-range"))!=null?e:"");return r?{start:parseInt(r[1],10),total:r[2]==="*"?0:parseInt(r[2],10)}:null}function ge(t,e){return d(this,null,function*(){const r=yield crypto.subtle.digest("SHA-1",new TextEncoder().encode(t)),s=Array.from(new Uint8Array(r)).map(a=>a.toString(16).padStart(2,"0")).join("");return`${e}${s}_${t.split("/").pop()}`})}var _n=3,gn=(t=>(t.VALID="valid",t.INVALID="invalid",t.DELETED="deleted",t))(gn||{}),ve=class{constructor(t,e,r,n,s={}){m(this,"modelManager"),m(this,"url"),m(this,"mmprojUrl"),m(this,"draftUrl"),m(this,"loraUrls"),m(this,"size"),m(this,"files");var a;this.modelManager=t,this.url=e,this.mmprojUrl=r,this.draftUrl=s.draftUrl,this.loraUrls=(a=s.loraUrls)!=null?a:[],n?(this.files=this.getAllFiles(n),this.size=ie(this.files.map(l=>l.metadata.originalSize))):(this.files=[],this.size=0)}open(){return d(this,null,function*(){if(this.size===-1)throw new p("Model is deleted from the cache; Call ModelManager.downloadModel to re-download the model","load_error");const t=[];for(const e of this.files){const r=yield this.modelManager.cacheManager.open(e.name);if(!r)throw new Error(`Failed to open file ${e.name}; Hint: the model may be invalid, please refresh it`);t.push(r)}return t})}validate(){const t=this.getAllUrls().length;if(this.size===-1)return"deleted";if(this.size<16||this.files.length!==t)return"invalid";for(const e of this.files)if(!e.metadata||e.metadata.originalSize!==e.size)return"invalid";return"valid"}refresh(){return d(this,arguments,function*(t={}){var e;const r=this.getAllUrls(),n=r.map((i,f)=>({url:i,index:f}));this.modelManager.logger.debug("Downloading model files:",r);const s=(e=this.modelManager.params.parallelDownloads)!=null?e:_n,a=yield this.getTotalDownloadSize(r),l=[],o=()=>d(this,null,function*(){for(;n.length>0;){const i=n.shift();if(!i)break;yield this.modelManager.cacheManager.download(i.url,q(N({},t),{metadataAdditional:{originalURL:i.url,mmprojURL:this.mmprojUrl,draftURL:this.draftUrl,loraURLs:this.loraUrls.length?this.loraUrls:void 0},progressCallback:({loaded:f})=>{var g;l[i.index]=f,(g=t.progressCallback)==null||g.call(t,{loaded:ie(l),total:a})}}))}}),c=[];for(let i=0;i<s;i++)c.push(o()),l.push(0);if(yield Promise.all(c),this.files=this.getAllFiles(yield this.modelManager.cacheManager.list()),this.files.length!==r.length)throw new Error(`Model file not found after download: ${this.url}`);this.size=this.files.reduce((i,f)=>i+f.metadata.originalSize,0)})}remove(){return d(this,null,function*(){this.files=this.getAllFiles(yield this.modelManager.cacheManager.list()),yield this.modelManager.cacheManager.deleteMany(t=>!!this.files.find(e=>e.name===t.name)),this.size=-1})}getAllUrls(){const t=[...ft.parseModelUrl(this.url)];return this.mmprojUrl&&t.push(this.mmprojUrl),this.draftUrl&&t.push(this.draftUrl),t.push(...this.loraUrls),[...new Set(t)]}getAllFiles(t){const e=[];for(const r of this.getAllUrls()){const n=t.find(s=>s.metadata.originalURL===r);n&&e.push(n)}return e}getTotalDownloadSize(t){return d(this,null,function*(){const r=(yield Promise.all(t.map(n=>fetch(n,{method:"HEAD"})))).map(n=>Number(n.headers.get("content-length")||"0"));return ie(r)})}},ft=class mt{constructor(e={}){m(this,"cacheManager"),m(this,"params"),m(this,"logger"),this.cacheManager=e.cacheManager||new ht,this.params=e,this.logger=e.logger||console}static parseModelUrl(e){var r;if(Array.isArray(e))return e;const n=/-(\d{5})-of-(\d{5})\.gguf(?:\?.*)?$/,s=e.match(/\.gguf(\?.*)?$/),a=(r=s==null?void 0:s[1])!=null?r:"",l=e.match(n);if(!l)return[e];const o=e.replace(n,""),c=l[2];return Array.from({length:Number(c)},(f,g)=>(g+1).toString().padStart(5,"0")).map(f=>`${o}-${f}-of-${c}.gguf${a}`)}getModels(){return d(this,arguments,function*(e={}){var r;const n=yield this.cacheManager.list();let s=[];for(const a of n){if(!a.metadata.originalURL)continue;const l=mt.parseModelUrl(a.metadata.originalURL),o=a.metadata.mmprojURL,c=l.length===1||l[0]===a.metadata.originalURL,i=a.metadata.originalURL===a.metadata.draftURL||!!((r=a.metadata.loraURLs)!=null&&r.includes(a.metadata.originalURL));c&&!i&&s.push(new ve(this,a.metadata.originalURL,o,n,{draftUrl:a.metadata.draftURL,loraUrls:a.metadata.loraURLs}))}return e.includeInvalid||(s=s.filter(a=>a.validate()==="valid")),s})}downloadModel(e){return d(this,arguments,function*(r,n={}){const s=le(r)?{url:r}:r;if(!Vt(s.url))throw new p(`Invalid model URL: ${s.url}; URL must ends with ".gguf"`,"download_error");const a=new ve(this,s.url,s.mmprojUrl,void 0,{draftUrl:s.draftUrl,loraUrls:s.loraUrls});return a.validate()!=="valid"&&(yield a.refresh(n)),a})}getModelOrDownload(e){return d(this,arguments,function*(r,n={}){var s;const a=yield this.getModels(),l=(c,i)=>c.length===i.length&&c.every((f,g)=>f===i[g]),o=a.find(c=>{var i;return c.url===r.url&&c.mmprojUrl===r.mmprojUrl&&c.draftUrl===r.draftUrl&&l(c.loraUrls,(i=r.loraUrls)!=null?i:[])});return o?((s=n.progressCallback)==null||s.call(n,{loaded:o.size,total:o.size}),o):this.downloadModel(r,n)})}clear(){return d(this,null,function*(){yield this.cacheManager.clear()})}},yn=(t=>(t[t.DEBUG=1]="DEBUG",t[t.INFO=2]="INFO",t[t.WARN=3]="WARN",t[t.ERROR=4]="ERROR",t))(yn||{}),$e={wasm:"https://cdn.jsdelivr.net/npm/@wllama/wllama-compat@4.0.0/wasm/wllama.wasm"},In=q(N({},console),{debug:()=>{}}),p=class extends Error{constructor(t,e="unknown_error"){super(t),m(this,"type"),this.type=e}},ne=class extends Error{constructor(){super("Operation aborted"),m(this,"name","AbortError")}},Ge=class extends Error{constructor(t,e){super(t),m(this,"name","RuntimeError"),m(this,"stack"),this.stack=e}},wn=t=>{const e=new Int16Array(t.length);for(let s=0;s<t.length;s++)e[s]=Math.max(-1,Math.min(1,t[s]))*32767;const r=new Uint8Array(e.buffer);let n="";for(let s=0;s<r.length;s+=32768)n+=String.fromCharCode(...r.subarray(s,s+32768));return btoa(n)},Un=t=>{const e=atob(t),r=new Uint8Array(e.length);for(let s=0;s<e.length;s++)r[s]=e.charCodeAt(s);const n=new Int16Array(r.buffer,0,r.length>>1);return Float32Array.from(n,s=>s/32768)},bn=8,vn=20,kn=class{constructor(t,e){this.proxy=t,this.reqId=e,m(this,"closed",!1),m(this,"pending",[]),m(this,"wakeUp",()=>{}),m(this,"sent",!1)}send(t){return d(this,null,function*(){if(!(yield this.proxy.wllamaAction("realtime_send",{_name:"rtsd_req",req_id:this.reqId,data_json:JSON.stringify(t)})).success)throw new p("Realtime session is closed","inference_error");this.sent=!0,this.wakeUp()})}appendAudio(t){return d(this,null,function*(){yield this.send({type:"input_audio_buffer.append",audio:wn(t)})})}events(){return Me(this,null,function*(){let t=0;for(;this.pending.length>0||!this.closed;){if(this.pending.length>0){yield this.pending.shift();continue}const e=yield new J(this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:this.reqId}));e.has_more||(this.closed=!0),this.sent&&(this.sent=!1,t=0),e.data_json?(t=0,this.pending.push(...JSON.parse(e.data_json))):++t>bn&&(yield new J(new Promise(r=>{const n=setTimeout(r,vn);this.wakeUp=()=>{clearTimeout(n),r()}})))}})}close(){return d(this,null,function*(){this.closed||(this.closed=!0,this.pending=[],this.wakeUp(),yield this.proxy.wllamaAction("cancel",{_name:"cncl_req",req_id:this.reqId}))})}},pt=class ke{constructor(e,r={}){m(this,"cacheManager"),m(this,"modelManager"),m(this,"compat",null),m(this,"proxy",null),m(this,"rpcWorkers",[]),m(this,"exitCount",0),m(this,"config"),m(this,"pathConfig"),m(this,"useMultiThread",!1),m(this,"nbThreads",1),m(this,"useEmbeddings",!1),m(this,"useRerank",!1),m(this,"loadedContextInfo",null),m(this,"seed"),m(this,"bosToken",-1),m(this,"eosToken",-1),m(this,"eotToken",-1),m(this,"eogTokens",new Set),m(this,"addBosToken",!1),m(this,"addEosToken",!1),m(this,"mediaMarker"),m(this,"chatTemplate"),m(this,"metadata"),m(this,"hasEncoder",!1),m(this,"decoderStartToken",-1),m(this,"chatTemplateKwargs",{});var n,s,a;if(Jt(),!e)throw new p("AssetsPathConfig is required");this.pathConfig=e,this.config=r,this.cacheManager=(n=r.cacheManager)!=null?n:new ht,this.modelManager=(a=r.modelManager)!=null?a:new ft({cacheManager:this.cacheManager,logger:(s=r.logger)!=null?s:console,parallelDownloads:r.parallelDownloads,allowOffline:r.allowOffline}),this.setCompat("default")}logger(){var e;return(e=this.config.logger)!=null?e:console}checkModelLoaded(){if(!this.isModelLoaded())throw new p("loadModel() is not yet called","model_not_loaded")}static getLibllamaVersion(){return de}setCompat(e,r){this.compat=e==="default"?$e:e}isModelLoaded(){return!!this.proxy&&!!this.metadata}getBOS(){return this.bosToken}getEOS(){return this.eosToken}getEOT(){return this.eotToken}isTokenEOG(e){return e===this.eosToken||e===this.eotToken||this.eogTokens.has(e)}getDecoderStartToken(){return this.decoderStartToken}getModelMetadata(){return this.checkModelLoaded(),this.metadata}isMultithread(){return this.checkModelLoaded(),this.useMultiThread}getNumThreads(){return this.checkModelLoaded(),this.useMultiThread?this.nbThreads:1}isEncoderDecoderArchitecture(){return this.checkModelLoaded(),this.hasEncoder}mustAddBosToken(){return this.checkModelLoaded(),this.addBosToken}mustAddEosToken(){return this.checkModelLoaded(),this.addEosToken}getChatTemplate(){var e;return this.checkModelLoaded(),(e=this.chatTemplate)!=null?e:null}isSupportWebGPU(){return Fe()}loadModelFromUrl(e){return d(this,arguments,function*(r,n={}){var s;const a=le(r)?{url:r}:r,o=((s=n.useCache)!=null?s:!0)?yield this.modelManager.getModelOrDownload(a,n):yield this.modelManager.downloadModel(a,n);return yield this.loadModel(o,n)})}loadModelFromHF(e){return d(this,arguments,function*(r,n={}){const s=yield on(r);return yield this.loadModelFromUrl(s,n)})}loadModel(e){return d(this,arguments,function*(r,n={}){var s,a,l,o,c,i,f,g,y,h,u,A,k;let _;if(r instanceof ve){const b=r;_=yield b.open();const P=b.draftUrl?b.files.findIndex(x=>x.metadata.originalURL===b.draftUrl):-1;if(P>=0){const[x]=_.splice(P,1);n=q(N({},n),{spec_draft_model:(s=n.spec_draft_model)!=null?s:x})}}else _=[...r];if(_.some(b=>b.size===0))throw new p("Input model (or splits) must be non-empty Blob or File","load_error");if(!this.pathConfig.default)throw new p('"default" is missing from pathConfig',"load_error");if(this.proxy)throw new p("Module is already initialized","load_error");const w=yield Pe(),R=Math.floor((navigator.hardwareConcurrency||1)/2),I=(a=n.n_threads)!=null?a:R;this.nbThreads=I,this.useMultiThread=w&&I>1;const U=((l=n.lora_adapters)!=null?l:[]).map(b=>N({},b)),B=U.flatMap(b=>b.blob?[b.blob]:[]);let E;try{E=yield Gt(_,n.spec_draft_model instanceof Blob?n.spec_draft_model:void 0,B)}catch(b){throw new p(b.message,"load_error")}let O=0;const G=[...U.map(b=>{var P;const x=b.blob?`/models/${E.loras[O++].name}`:b.path;if(!x)throw new p("A LoRA adapter needs a path or a blob","load_error");return{path:x,scale:(P=b.scale)!=null?P:1}}),...E.loras.slice(B.length).map(b=>({path:`/models/${b.name}`,scale:1}))],W=this.getWorkerResources();n.n_gpu_layers===0?W.noWebGPU=!0:ce()&&Fe()&&(W.compat||ae())&&this.logger().warn("WebGPU on Firefox is slower than on other browsers, due to a Firefox bug (https://bugzilla.mozilla.org/show_bug.cgi?id=1870699). wllama works around most of it, see https://github.com/ngxson/wllama/issues/296");const z=this.pickRpcWorkers(n,W),F=n.rpc_workers===void 0?this.autoRpcMemMax(E.llm,W):void 0;this.proxy=new ue(W,this.useMultiThread?I:0,(o=this.config.suppressNativeLog)!=null?o:!1,this.logger());let M=(c=n.log_level)!=null?c:2;this.config.suppressNativeLog&&(M=9999);const C=this.proxy,j=[],L=()=>d(this,null,function*(){if(this.proxy===C)yield this.exit();else{yield C.wllamaExit();for(const b of j)yield b.wllamaExit()}});let T;try{const b=yield this.startRpcWorkers(z,W,j);yield C.moduleInit(E.all,b),this.logger().debug("Calling wllamaStart...");const P=yield C.wllamaStart();if(!P.success)throw new p(`Error while calling start function, result = ${P}`);if(yield this.checkWasmVersion(P.version),this.logger().debug("Loading model..."),T=yield C.wllamaAction("load",{_name:"load_req",log_level:M,use_mmap:!re(W.compat),use_mlock:!1,n_gpu_layers:(i=n.n_gpu_layers)!=null?i:99999,token_embd_on_gpu:(f=n.token_embd_on_gpu)!=null?f:!0,rpc_mem_max:F,n_ctx:(g=n.n_ctx)!=null?g:1024,n_threads:this.useMultiThread?I:1,n_ctx_auto:!1,mmproj_path:E.mmproj?`/models/${at}`:void 0,model_paths:E.llm.map(x=>`models/${x.name}`),embeddings:n.embeddings,offload_kqv:n.offload_kqv,n_batch:n.n_batch,n_ubatch:n.n_ubatch,pooling_type:n.pooling_type,rope_scaling_type:n.rope_scaling_type,rope_freq_base:n.rope_freq_base,rope_freq_scale:n.rope_freq_scale,yarn_ext_factor:n.yarn_ext_factor,yarn_attn_factor:n.yarn_attn_factor,yarn_beta_fast:n.yarn_beta_fast,yarn_beta_slow:n.yarn_beta_slow,yarn_orig_ctx:n.yarn_orig_ctx,cache_type_k:n.cache_type_k,cache_type_v:n.cache_type_v,n_parallel:(y=n.n_parallel)!=null?y:4,kv_unified:(h=n.kv_unified)!=null?h:!0,flash_attn:n.flash_attn,swa_full:n.swa_full,chat_template:n.chat_template,jinja:n.jinja,reasoning:n.reasoning,image_min_tokens:n.image_min_tokens,image_max_tokens:n.image_max_tokens,warmup:n.warmup,no_kv_offload:n.no_kv_offload,mmproj_offload:n.mmproj_offload,cont_batching:n.cont_batching,n_keep:n.n_keep,ctx_shift:n.ctx_shift,cache_idle_slots:n.cache_idle_slots,n_cache_reuse:n.n_cache_reuse,lora_paths:G.length?G.map(x=>x.path):void 0,lora_scales:G.length?G.map(x=>{var v;return(v=x.scale)!=null?v:1}):void 0,lora_init_without_apply:n.lora_init_without_apply,spec_draft_model:E.draft?`/models/${lt}`:n.spec_draft_model,spec_draft_ngl:n.spec_draft_ngl,spec_draft_n_max:n.spec_draft_n_max,spec_draft_n_min:n.spec_draft_n_min,spec_draft_p_min:n.spec_draft_p_min,spec_draft_threads:n.spec_draft_threads,spec_draft_threads_batch:n.spec_draft_threads_batch,spec_type:(A=n.spec_type)!=null?A:(u=E.draft)==null?void 0:u.spec_type,spec_ngram_simple_size_n:n.spec_ngram_simple_size_n,spec_ngram_simple_size_m:n.spec_ngram_simple_size_m,spec_ngram_simple_min_hits:n.spec_ngram_simple_min_hits,spec_ngram_mod_n_min:n.spec_ngram_mod_n_min,spec_ngram_mod_n_max:n.spec_ngram_mod_n_max,spec_ngram_mod_n_match:n.spec_ngram_mod_n_match,kv_overrides_keys:n.kv_overrides?Object.keys(n.kv_overrides):void 0,kv_overrides_vals:n.kv_overrides?Object.values(n.kv_overrides):void 0,reasoning_budget_tokens:n.reasoning_budget_tokens,reasoning_budget_message:n.reasoning_budget_message,reasoning_format:n.reasoning_format,skip_chat_parsing:n.skip_chat_parsing,prefill_assistant:n.prefill_assistant}),!T.success&&!T.n_rpc_workers)throw new p("Failed to load model","load_error")}catch(b){throw yield L(),b}if(!T.success){this.logger().debug(`The model does not fit in one wasm instance, using ${T.n_rpc_workers} rpc workers`);const b=this.exitCount;if(yield L(),this.exitCount!==b+1)throw new p("exit() was called while the model was loading","load_error");return yield this.loadModel(_,q(N({},n),{rpc_workers:T.n_rpc_workers}))}const S=q(N({},T),{metadata:{}});for(let b=0;b<T.metadata_key.length;b++)S.metadata[T.metadata_key[b]]=T.metadata_val[b];this.seed=n.seed,this.bosToken=S.token_bos,this.eosToken=S.token_eos,this.eotToken=S.token_eot,this.useEmbeddings=!!n.embeddings,this.useRerank=n.pooling_type=="rank",this.metadata={hparams:{nVocab:S.n_vocab,nCtxTrain:S.n_ctx_train,nEmbd:S.n_embd,nLayer:S.n_layer},meta:S.metadata},this.hasEncoder=!!S.has_encoder,this.decoderStartToken=S.token_decoder_start,this.addBosToken=S.add_bos_token,this.addEosToken=S.add_eos_token,this.chatTemplate=S.metadata["tokenizer.chat_template"],this.loadedContextInfo=S,this.eogTokens=new Set(S.list_tokens_eog),this.mediaMarker=S.media_marker,this.chatTemplateKwargs=(k=n.default_template_kwargs)!=null?k:{},this.logger().debug({loadedCtxInfo:S})})}getLoadedContextInfo(){if(this.checkModelLoaded(),!this.loadedContextInfo)throw new p("Loaded context info is not available");return N({},this.loadedContextInfo)}createEmbedding(e){return d(this,null,function*(){if(this.checkModelLoaded(),!this.useEmbeddings)throw new p("Embeddings is not enabled. Please set it via LoadModelParams.embeddings");if(e.embd_normalize!==void 0&&(!Number.isInteger(e.embd_normalize)||e.embd_normalize<-1))throw new p("embd_normalize must be an integer >= -1","inference_error");const{input:r,files:n}=this.prepareEmbeddingInput(e.input),s=yield this.proxy.wllamaAction("embedding",{_name:"embd_req",data_json:JSON.stringify(q(N({},e),{input:r})),files:n.map(a=>new Uint8Array(a))});if(!s.success)throw new p(s.message||"Model failed to start inference","inference_error");return yield this.getResponse(e,!1,s.req_id)})}createRerank(e){return d(this,null,function*(){var r,n;if(this.checkModelLoaded(),!this.useEmbeddings||!this.useRerank)throw new p("Rerank is not enabled. Please set it via LoadModelParams: embeddings = true and pooling_type = rank");const s=(r=e.top_n)!=null?r:e.documents.length;let a=0;const l=[];for(let o=0;o<e.documents.length;o++){const c=yield this.proxy.wllamaAction("rerank",{_name:"rrnk_req",data_json:JSON.stringify({query:e.query,document:e.documents[o]})});if(!c.success)throw new p("Model failed to start reranking","inference_error");const{score:i,tokens_evaluated:f}=yield this.getSingleResult(c.req_id,"reranking");a+=f,l.push({index:o,score:i})}return l.sort((o,c)=>c.score-o.score),{model:(n=this.getModelMetadata().meta["general.name"])!=null?n:"",object:"list",usage:{prompt_tokens:a,total_tokens:a},results:l.slice(0,s).map(({index:o,score:c})=>({index:o,relevance_score:c}))}})}createSystemOne(e){return d(this,null,function*(){this.checkModelLoaded();const r=yield this.proxy.wllamaAction("systemone",{_name:"sys1_req",data_json:JSON.stringify(e)});if(!r.success)throw new p("Model failed to start systemone","inference_error");return yield this.getSingleResult(r.req_id,"systemone")})}createSpeech(e){return d(this,null,function*(){this.checkModelLoaded();const r=this.getSpeechChunks(e,this.proxy);if(e.stream)return r;try{for(var n=Ve(r),s,a,l;s=!(a=yield n.next()).done;s=!1){const o=a.value;if(o.final)return{audio:o.audio,sample_rate:o.sample_rate}}}catch(o){l=[o]}finally{try{s&&(a=n.return)&&(yield a.call(n))}finally{if(l)throw l[0]}}throw new p("No speech result received","inference_error")})}createTranscription(e){return d(this,null,function*(){if(this.checkModelLoaded(),!this.supportInputModality("audio"))throw new p("Audio input is not supported by the loaded model","inference_error");if(e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(q(N({},e),{stream:!1}))})}createRealtimeSession(){return d(this,arguments,function*(e={}){this.checkModelLoaded();const r=this.seed!==void 0?{seed:this.seed}:{},n=yield this.proxy.wllamaAction("realtime_start",{_name:"rtst_req",data_json:JSON.stringify(N(N({},r),e))});if(!n.success)throw new p(n.message||"Model failed to start realtime session","inference_error");return new kn(this.proxy,n.req_id)})}createChatCompletion(e){return d(this,null,function*(){var r;if(Object.keys(this.chatTemplateKwargs).length>0&&(e=q(N({},e),{chat_template_kwargs:N(N({},this.chatTemplateKwargs),(r=e.chat_template_kwargs)!=null?r:{})})),e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(q(N({},e),{stream:!1}))})}createCompletion(e){return d(this,null,function*(){if(e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(q(N({},e),{stream:!1}))})}createCompletionImpl(e){return d(this,null,function*(){this.checkModelLoaded();const r=!!e.stream,n=!!e.messages,s=!!e.file,a={};this.seed!==void 0&&(a.seed=this.seed);let l=[];if(s){const c=e,{file:i}=c,f=Ae(c,["file"]);l=[i];const g={};for(const y of["stream","max_tokens","temperature"])f[y]!==void 0&&(g[y]=String(f[y]));e=N(N({},f),g)}if(n){const c=this.prepareMultimodalInput(e);e=c.params,l=c.files}const o=yield this.proxy.wllamaAction("completion",{_name:"cmpl_req",is_chat:n,is_asr:s,data_json:JSON.stringify(N(N({},e),a)),files:l.map(c=>new Uint8Array(c))});if(!o.success)throw new p("Model failed to start inference","inference_error");return yield this.getResponse(e,r,o.req_id)})}createCompletionGenerator(e){return new Promise(r=>{const n=Kt(s=>{this.createCompletionImpl(q(N({},e),{onData:a=>s(a)})).then(()=>s(void 0,!0)).catch(a=>s(void 0,!1,a))});r(n())})}supportInputModality(e){if(this.checkModelLoaded(),e==="image")return!!this.loadedContextInfo.has_image_input;if(e==="audio")return!!this.loadedContextInfo.has_audio_input;if(e==="video")return!!this.loadedContextInfo.has_video_input;throw new p("Unsupported modality: "+e,"unknown_error")}saveSlotState(e=0){return d(this,null,function*(){this.checkModelLoaded();const r=yield this.proxy.wllamaAction("slot_save",{_name:"slsv_req",id_slot:e});if(!r.success)throw new p(r.message||"Failed to save slot state","inference_error");return r.data})}restoreSlotState(e,r=0){return d(this,null,function*(){this.checkModelLoaded();const n=yield this.proxy.wllamaAction("slot_restore",{_name:"slrs_req",id_slot:r,data:e});if(!n.success)throw new p(n.message||"Failed to restore slot state","inference_error");return n.n_tokens})}tokenize(e){return d(this,arguments,function*(r,n={}){var s,a,l;this.checkModelLoaded();const o=yield this.proxy.wllamaAction("tokenize",{_name:"tokn_req",data_json:JSON.stringify({content:r,add_special:(s=n.addSpecial)!=null?s:!1,parse_special:(a=n.parseSpecial)!=null?a:!0,with_pieces:(l=n.withPieces)!=null?l:!1})});return JSON.parse(o.data_json).tokens})}detokenize(e){return d(this,null,function*(){this.checkModelLoaded();const r=yield this.proxy.wllamaAction("detokenize",{_name:"dtkn_req",data_json:JSON.stringify({tokens:e})});return JSON.parse(r.data_json).content})}exit(){return d(this,null,function*(){this.exitCount++;const e=this.proxy,r=this.rpcWorkers;this.proxy=null,this.rpcWorkers=[],yield e==null?void 0:e.wllamaExit();for(const n of r)yield n.wllamaExit()})}pickRpcWorkers(e,r){if(e.rpc_workers!==void 0){const n=e.rpc_workers;if(!Number.isInteger(n)||n<0||n>Te)throw new p(`rpc_workers must be an integer from 0 to ${Te}`,"load_error");if(e.rpc_workers>0&&!this.useMultiThread)throw new p("rpc_workers needs multi-thread, see the Cross-Origin headers in README","load_error");if(e.rpc_workers>0&&!re(r.compat))throw new p(ke.RPC_NEEDS_ASYNC_READ,"load_error");return e.rpc_workers}return 0}autoRpcMemMax(e,r){const n=e.reduce((s,a)=>s+a.blob.size,0);if(!(n<Ie.autoMinSize)){if(!re(r.compat)){if(n>=Ke.maxFileSize)throw new p(ke.RPC_NEEDS_ASYNC_READ,"load_error");return}return this.useMultiThread?Ie.mainMemMax:void 0}}startRpcWorkers(e,r,n){return d(this,null,function*(){var s;if(e<=0)return;const a=16*1024*1024,l=64,o=this.useMultiThread?this.nbThreads:0,c=[];for(let f=0;f<e;f++){const g=5001+f,y=new SharedArrayBuffer(l+2*a),h=new ue(q(N({},r),{noWebGPU:!0}),o,(s=this.config.suppressNativeLog)!=null?s:!1,this.logger());this.rpcWorkers.push(h),n.push(h),yield h.moduleInit([],{env:{},channels:[{port:g,sab:y,role:"server"}]}),yield h.rpcServe(g,Math.max(o,1)),c.push({port:g,sab:y,role:"client"})}return{env:{WLLAMA_RPC_SERVERS:c.map(f=>`127.0.0.1:${f.port}`).join(",")},channels:c}})}testBackendOps(){return d(this,arguments,function*(e=[]){var r;if(!this.pathConfig.default)throw new p('"default" is missing from pathConfig',"load_error");if(!(yield Pe()))throw new p("Multi-threading is required to run backend ops tests, but it is not supported in the current environment.");const n=new ue(this.getWorkerResources(),0,(r=this.config.suppressNativeLog)!=null?r:!1,this.logger());try{yield n.moduleInit([]);const s=yield n.wllamaStart();if(!s.success)throw new p(`Error while calling start function, result = ${s}`);const a=yield n.wllamaAction("test_backend_ops",{_name:"tbop_req",args:["test-backend-ops",...e]});return{retcode:a.retcode,success:a.success}}finally{yield n.wllamaExit()}})}_getDebugInfo(){return d(this,null,function*(){return this.checkModelLoaded(),yield this.proxy.wllamaDebug()})}jsonDecode(e){try{return JSON.parse(e)}catch{throw this.logger().error("Failed to parse JSON:",e),new p("Failed to parse model output","inference_error")}}replaceMedia(e,r){return e.map(n=>{if(n.type==="text")return n;if(!this.mediaMarker)throw new p("Media marker is undefined","inference_error");return r.push(n.data),{type:"text",text:this.mediaMarker}})}prepareMultimodalInput(e){const r=e.messages,n=[],s=[];for(const a of r)Array.isArray(a.content)?n.push(q(N({},a),{content:this.replaceMedia(a.content,s)})):n.push(a);return{params:q(N({},e),{messages:n}),files:s}}prepareEmbeddingInput(e){const r=[],n=o=>typeof o=="object"&&o!==null&&"type"in o&&(o.type==="text"||o.type==="image"),s=o=>Array.isArray(o)&&o.length>0&&o.every(n),a=o=>{if(o.some(i=>i.type==="text"&&typeof i.text!="string"))throw new p('Text input must contain a string in "text"',"inference_error");const c=this.replaceMedia(o,r).map(i=>i.text).join("");if(c.length===0)throw new p("Input content cannot be empty","inference_error");return c};let l=e;if(s(e)?l=a(e):Array.isArray(e)&&e.length>0&&e.every(s)&&(l=e.map(a)),r.length>0&&!this.supportInputModality("image"))throw new p("Image input is not supported by the loaded model","inference_error");return{input:l,files:r}}cancelRequest(e){return d(this,null,function*(){try{yield this.proxy.wllamaAction("cancel",{_name:"cncl_req",req_id:e})}catch(r){this.logger().warn("Failed to cancel request",e,r)}})}getSpeechChunks(e,r){return Me(this,null,function*(){const n=e,{speaker_ref:s,abortSignal:a}=n,l=Ae(n,["speaker_ref","abortSignal"]);if(a!=null&&a.aborted)throw new ne;if(this.proxy!==r)throw new p("The model of this speech stream is not loaded anymore","inference_error");const o=this.seed!==void 0?{seed:this.seed}:{},c=yield new J(r.wllamaAction("tts",{_name:"tts__req",data_json:JSON.stringify(N(N({},o),l)),files:s?[new Uint8Array(s)]:[]}));if(!c.success)throw new p(c.message||"Model failed to start speech generation","inference_error");const i=c.req_id,f=()=>d(this,null,function*(){this.proxy===r&&(yield this.cancelRequest(i))}),g=()=>void f();a==null||a.addEventListener("abort",g,{once:!0});let y=!1;try{for(;;){if(a!=null&&a.aborted)throw new ne;const h=yield new J(r.wllamaAction("get_result",{_name:"gres_req",req_id:i}));if(a!=null&&a.aborted)throw new ne;if(y=!h.has_more,h.data_json){const u=this.jsonDecode(h.data_json);if(h.is_error)throw new p(u.message||"Unknown speech error","inference_error");yield{audio:h.data_raw.slice().buffer,sample_rate:u.sample_rate,final:u.final}}if(y)return}}finally{a==null||a.removeEventListener("abort",g),y||(yield new J(f()))}})}getSingleResult(e,r){return d(this,null,function*(){let n=!1;try{for(;;){const s=yield this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:e}),a=s.data_json;if(a&&a.length>0){if(s.is_error){const l=this.jsonDecode(a);throw new p(l.message||`Unknown ${r} error`,"inference_error")}return n=!0,this.jsonDecode(a)}if(!s.has_more){n=!0;break}}throw new p(`No ${r} result received`,"inference_error")}finally{n||(yield this.cancelRequest(e))}})}getResponse(e,r,n){return d(this,null,function*(){var s,a;let l=null,o=!1;try{for(;;){if((s=e.abortSignal)!=null&&s.aborted)throw new ne;const c=yield this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:n}),i=c.data_json;if(!i||i.length===0){if(c.has_more)continue;o=!0;break}if(i=="null")continue;let f=this.jsonDecode(i);if(l=f,c.is_error)throw this.logger().error("Model returned an error:",f),new p(f.message||"Unknown inference error","inference_error");if(r){Array.isArray(f)||(f=[f]);for(const g of f)(a=e.onData)==null||a.call(e,g),l=g}if(!c.has_more){o=!0;break}}}finally{o||(yield this.cancelRequest(n))}return l})}checkWasmVersion(e){return d(this,null,function*(){const r=s=>s==null?void 0:s.split("-").pop();if(r(e)===r(de))return;const n=`wasm file version (${e??"unknown"}) does not match the expected version (${de})`;if(this.config.skipVersionCheck){this.logger().warn(n);return}throw yield this.exit(),new p(`${n}. Use the wasm file from the same release, or set skipVersionCheck to ignore this error`,"version_mismatch")})}getWorkerResources(){const e={wasmPath:Re(this.pathConfig.default),compat:!1};return(ce()?!ot():Qt())&&(this.compat?(this.compat.wasm===$e.wasm&&(this.logger().warn("Compatibility mode is activated, using resources from CDN. To use local resources, please refer to @wllama/wllama-compat package."),this.logger().warn("IMPORTANT: Performance will be significantly degraded in compatibility mode.")),e.wasmPath=Re(this.compat.wasm),e.jsPath=this.compat.worker,e.compat=!0):this.logger().warn("Not using compat mode, the browser does not support JSPI or wasm relaxed SIMD: WebGPU and models over 4GB are disabled")),ce()&&!ae()&&this.logger().warn('This version of Firefox does not support JSPI, WebGPU and models over 4GB are disabled. Consider updating it, or enabling "javascript.options.wasm_js_promise_integration" in "about:config".'),e}};m(pt,"RPC_NEEDS_ASYNC_READ","The model does not fit in one wasm instance (4GB): rpc workers need a browser with JSPI, or the compat build (see setCompat)");var Ln=pt,Mn=2,Nn=32,An=512,Sn=4,En=.9,Rn=3e4,xn=[87,76,86,70],Cn=1,Be=24,Pn=(t,e,r)=>{const n=Math.min(Math.max(Math.floor(t*e),Sn),Math.floor(r));return Array.from({length:n},(s,a)=>a*t/n)},_t=(t,e)=>new Promise((r,n)=>{const s=()=>{clearTimeout(o),t.removeEventListener(e,a),t.removeEventListener("error",l)},a=()=>{s(),r()},l=()=>{var c;s();const i=((c=t.error)==null?void 0:c.message)||"unknown error";n(new p(`Cannot read video: ${i}`,"inference_error"))},o=setTimeout(()=>{s(),n(new p(`Timeout on video event: ${e}`,"inference_error"))},Rn);t.addEventListener(e,a),t.addEventListener("error",l)}),He=(t,e)=>{const r=_t(t,"seeked");return t.currentTime=e,r},Fn=t=>new Promise((e,r)=>{t.toBlob(n=>n?e(n):r(new p("Cannot encode video frame","inference_error")),"image/jpeg",En)}),gt=(t,e,r)=>d(void 0,null,function*(){var n,s,a;const l=(n=e.fps)!=null?n:Mn,o=(s=e.maxFrames)!=null?s:Nn,c=(a=e.maxEdge)!=null?a:An;if(!(l>0)||!(o>=1)||!(c>=1))throw new p("fps, maxFrames and maxEdge must be positive","inference_error");if(typeof document>"u")throw new p("Video sampling needs the DOM, it cannot run in a web worker","inference_error");const i=document.createElement("video");i.muted=!0,i.playsInline=!0,i.preload="auto";const f=typeof t=="string";f&&(i.crossOrigin="anonymous");const g=f?t:URL.createObjectURL(t);try{const y=_t(i,"loadeddata");if(i.src=g,yield y,!i.videoWidth||!i.videoHeight)throw new p("File has no video track","inference_error");if(Number.isFinite(i.duration)||(yield He(i,Number.MAX_SAFE_INTEGER)),!Number.isFinite(i.duration)||i.duration<=0)throw new p("Cannot get video duration","inference_error");const h=Math.min(1,c/Math.max(i.videoWidth,i.videoHeight)),u=document.createElement("canvas");u.width=Math.max(1,Math.round(i.videoWidth*h)),u.height=Math.max(1,Math.round(i.videoHeight*h));const A=u.getContext("2d",{willReadFrequently:!0});if(!A)throw new p("Cannot create 2D canvas","inference_error");const k=i.duration,_=Pn(k,l,o);for(let w=0;w<_.length;w++)yield He(i,_[w]),A.clearRect(0,0,u.width,u.height),A.drawImage(i,0,0,u.width,u.height),yield r({ctx:A,time:_[w],index:w,count:_.length,fps:_.length/k})}finally{i.removeAttribute("src"),i.load(),f||URL.revokeObjectURL(g)}}),Tn=(t,...e)=>d(void 0,[t,...e],function*(r,n={}){const s=[];return yield gt(r,n,a=>d(void 0,[a],function*({ctx:l,time:o}){const c=yield Fn(l.canvas);s.push({time:o,data:yield c.arrayBuffer()})})),s}),Dn=(t,...e)=>d(void 0,[t,...e],function*(r,n={}){let s=new Uint8Array(0);return yield gt(r,n,({ctx:a,index:l,count:o,fps:c})=>{const{width:i,height:f}=a.canvas,g=i*f*3;if(l===0){s=new Uint8Array(Be+o*g),s.set(xn);const u=new DataView(s.buffer);u.setUint32(4,Cn,!0),u.setUint32(8,i,!0),u.setUint32(12,f,!0),u.setUint32(16,o,!0),u.setFloat32(20,c,!0)}const y=a.getImageData(0,0,i,f).data;let h=Be+l*g;for(let u=0;u<y.length;u+=4)s[h++]=y[u],s[h++]=y[u+1],s[h++]=y[u+2]}),s.buffer}),qn=(t,...e)=>d(void 0,[t,...e],function*(r,n={}){return(yield Tn(r,n)).flatMap(({time:a,data:l})=>[{type:"text",text:`<${a.toFixed(1)} seconds>`},{type:"image",data:l}])});export{pn as CacheManager,me as DOWNLOAD_CONFIG,yn as LogLevel,In as LoggerWithoutDebug,ve as Model,ft as ModelManager,gn as ModelValidationStatus,mn as POLYFILL_ETAG,Ln as Wllama,ne as WllamaAbortError,p as WllamaError,kn as WllamaRealtimeSession,Ge as WllamaRuntimeError,Un as decodeRealtimeAudio,wn as encodeRealtimeAudio,cn as getHFFileSHA256,on as getHFModelSource,Pn as getVideoSampleTimes,Vt as isValidGgufFile,Dn as sampleVideo,Tn as sampleVideoFrames,qn as videoToMessageContent};

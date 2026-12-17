var Nt=Object.defineProperty,At=Object.defineProperties,Mt=Object.getOwnPropertyDescriptors,oe=Object.getOwnPropertySymbols,Xe=Object.prototype.hasOwnProperty,Ze=Object.prototype.propertyIsEnumerable,ke=(t,e)=>(e=Symbol[t])?e:Symbol.for("Symbol."+t),Et=Math.pow,Ne=(t,e,r)=>e in t?Nt(t,e,{enumerable:!0,configurable:!0,writable:!0,value:r}):t[e]=r,N=(t,e)=>{for(var r in e||(e={}))Xe.call(e,r)&&Ne(t,r,e[r]);if(oe)for(var r of oe(e))Ze.call(e,r)&&Ne(t,r,e[r]);return t},O=(t,e)=>At(t,Mt(e)),Pe=(t,e)=>{var r={};for(var n in t)Xe.call(t,n)&&e.indexOf(n)<0&&(r[n]=t[n]);if(t!=null&&oe)for(var n of oe(t))e.indexOf(n)<0&&Ze.call(t,n)&&(r[n]=t[n]);return r},m=(t,e,r)=>Ne(t,typeof e!="symbol"?e+"":e,r),d=(t,e,r)=>new Promise((n,s)=>{var a=i=>{try{o(r.next(i))}catch(c){s(c)}},l=i=>{try{o(r.throw(i))}catch(c){s(c)}},o=i=>i.done?n(i.value):Promise.resolve(i.value).then(a,l);o((r=r.apply(t,e)).next())}),Y=function(t,e){this[0]=t,this[1]=e},Se=(t,e,r)=>{var n=(l,o,i,c)=>{try{var f=r[l](o),p=(o=f.value)instanceof Y,w=f.done;Promise.resolve(p?o[0]:o).then(h=>p?n(l==="return"?l:"next",o[1]?{done:h.done,value:h.value}:h,i,c):i({value:h,done:w})).catch(h=>n("throw",h,i,c))}catch(h){c(h)}},s=l=>a[l]=o=>new Promise((i,c)=>n(l,o,i,c)),a={};return r=r.apply(t,e),a[ke("asyncIterator")]=()=>a,s("next"),s("throw"),s("return"),a},et=(t,e,r)=>(e=t[ke("asyncIterator")])?e.call(t):(t=t[ke("iterator")](),e={},r=(n,s)=>(s=t[n])&&(e[n]=a=>new Promise((l,o,i)=>(a=s.call(t,a),i=a.done,Promise.resolve(a.value).then(c=>l({value:c,done:i}),o)))),r("next"),r("return"),e),tt={maxFileSize:4*1024*1024*1024-1,shardSize:2*1024*1024*1024},nt=1179993927,rt="general.alignment",St="split.no",st="split.count",Rt="split.tensors.count",xt={0:1,1:1,2:2,3:2,4:4,5:4,6:4,7:1,10:8,11:8,12:8},at=class extends Error{},Ct=class{constructor(t){this.bytes=t,m(this,"pos",0),m(this,"view"),this.view=new DataView(t.buffer,t.byteOffset,t.byteLength)}need(t){if(this.pos+t>this.bytes.byteLength)throw new at}u32(){this.need(4);const t=this.view.getUint32(this.pos,!0);return this.pos+=4,t}u16(){this.need(2);const t=this.view.getUint16(this.pos,!0);return this.pos+=2,t}u64(){this.need(8);const t=Number(this.view.getBigUint64(this.pos,!0));return this.pos+=8,t}skip(t){this.need(t),this.pos+=t}str(){const t=this.u64();this.need(t);const e=new TextDecoder().decode(this.bytes.subarray(this.pos,this.pos+t));return this.pos+=t,e}skipValue(t){if(t===8)this.skip(this.u64());else if(t===9){const e=this.u32(),r=this.u64();if(e===8||e===9)for(let n=0;n<r;n++)this.skipValue(e);else this.skip(r*this.typeSize(e))}else this.skip(this.typeSize(t))}slice(t){return this.bytes.slice(t,this.pos)}typeSize(t){const e=xt[t];if(e===void 0)throw new Error(`Unknown GGUF type ${t}`);return e}},Pt=t=>{const e=new Ct(t);if(e.u32()!==nt)throw new Error("Not a GGUF file");const r=e.u32();if(r<2)throw new Error(`Unsupported GGUF version ${r}`);const n=e.u64(),s=e.u64(),a=[];let l=32,o=0,i="",c="";for(let w=0;w<s;w++){const h=e.pos,u=e.str(),M=e.u32();u===rt&&M===4?l=e.u32():u===st&&M===2?o=e.u16():u==="general.architecture"&&M===8?i=e.str():u==="general.type"&&M===8?c=e.str():e.skipValue(M),a.push({key:u,raw:e.slice(h)})}const f=[];for(let w=0;w<n;w++){const h=e.pos,u=e.str(),M=e.u32();e.skip(M*8+4);const k=e.slice(h);f.push({name:u,raw:k,offset:e.u64()})}const p=Math.ceil(e.pos/l)*l;return{version:r,splitCount:o,arch:i,type:c,kvs:a,tensors:f,alignment:l,dataStart:p}},lt=t=>d(void 0,null,function*(){let e=8388608;for(;;){e=Math.min(e,t.size);const r=new Uint8Array(yield t.slice(0,e).arrayBuffer());try{return Pt(r)}catch(n){if(!(n instanceof at)||e===t.size)throw n;e*=4}}}),Tt=t=>d(void 0,null,function*(){const e=yield lt(t);return{arch:e.arch,type:e.type,splitCount:e.splitCount,tensorNames:e.tensors.map(r=>r.name)}}),Ut=class{constructor(){m(this,"parts",[]),m(this,"length",0)}bytes(t){this.parts.push(t),this.length+=t.byteLength}num(t,e,r){const n=new Uint8Array(e);r(new DataView(n.buffer)),this.bytes(n)}u16(t){this.num(t,2,e=>e.setUint16(0,t,!0))}u32(t){this.num(t,4,e=>e.setUint32(0,t,!0))}i32(t){this.num(t,4,e=>e.setInt32(0,t,!0))}u64(t){this.num(t,8,e=>e.setBigUint64(0,BigInt(t),!0))}str(t){const e=new TextEncoder().encode(t);this.u64(e.byteLength),this.bytes(e)}finish(t){const e=Math.ceil(this.length/t)*t,r=new Uint8Array(e);let n=0;for(const s of this.parts)r.set(s,n),n+=s.byteLength;return r}},It=t=>d(void 0,null,function*(){const{maxFileSize:e,shardSize:r}=tt;if(t.size<e)return[t];const n=yield lt(t);if(n.splitCount>1)throw new Error("A shard of a split GGUF is bigger than 4GB, please split the model into smaller shards");const{tensors:s,alignment:a,dataStart:l}=n,o=t.size-l,i=[];let c=0;s.forEach((h,u)=>{const M=u+1<s.length?s[u+1].offset:o;if(M<h.offset||u===0&&h.offset!==0)throw new Error("GGUF tensors are not stored in order");(i.length===0||M-c>r)&&(i.push([]),c=h.offset),i[i.length-1].push(h)});const f=n.kvs.find(h=>h.key===rt),p=(t.name||"model").replace(/\.gguf$/i,""),w=h=>String(h).padStart(5,"0");return i.map((h,u)=>{const M=h[0].offset,k=u+1<i.length?i[u+1][0].offset:o,g=u===0?n.kvs.filter(L=>!L.key.startsWith("split.")):f?[f]:[],v=new Ut;v.u32(nt),v.u32(n.version),v.u64(h.length),v.u64(g.length+3);for(const L of g)v.bytes(L.raw);v.str(St),v.u32(2),v.u16(u),v.str(st),v.u32(2),v.u16(i.length),v.str(Rt),v.u32(5),v.i32(s.length);for(const L of h)v.bytes(L.raw),v.u64(L.offset-M);const I=v.finish(a),F=t.slice(l+M,l+k);return new File([I,F],`${p}-${w(u+1)}-of-${w(i.length)}.gguf`)})}),ot=1,it={erro_evt:{name:"erro_evt",structName:"glue_msg_error",className:"GlueMsgError",fields:[{type:"str",name:"message",isNullable:!1}]},load_req:{name:"load_req",structName:"glue_msg_load_req",className:"GlueMsgLoadReq",fields:[{type:"arr_str",name:"model_paths",isNullable:!1},{type:"str",name:"mmproj_path",isNullable:!0},{type:"bool",name:"n_ctx_auto",isNullable:!1},{type:"bool",name:"use_mmap",isNullable:!1},{type:"bool",name:"use_mlock",isNullable:!1},{type:"int",name:"n_gpu_layers",isNullable:!1},{type:"bool",name:"token_embd_on_gpu",isNullable:!0},{type:"bool",name:"moe_cpu",isNullable:!0},{type:"bool",name:"moe_disk",isNullable:!0},{type:"int",name:"moe_cache_mib",isNullable:!0},{type:"int",name:"rpc_mem_max",isNullable:!0},{type:"int",name:"n_ctx",isNullable:!1},{type:"int",name:"n_threads",isNullable:!1},{type:"str",name:"model_alias",isNullable:!0},{type:"int",name:"log_level",isNullable:!0},{type:"bool",name:"embeddings",isNullable:!0},{type:"bool",name:"offload_kqv",isNullable:!0},{type:"int",name:"n_batch",isNullable:!0},{type:"int",name:"n_ubatch",isNullable:!0},{type:"int",name:"n_parallel",isNullable:!0},{type:"str",name:"pooling_type",isNullable:!0},{type:"str",name:"rope_scaling_type",isNullable:!0},{type:"float",name:"rope_freq_base",isNullable:!0},{type:"float",name:"rope_freq_scale",isNullable:!0},{type:"float",name:"yarn_ext_factor",isNullable:!0},{type:"float",name:"yarn_attn_factor",isNullable:!0},{type:"float",name:"yarn_beta_fast",isNullable:!0},{type:"float",name:"yarn_beta_slow",isNullable:!0},{type:"int",name:"yarn_orig_ctx",isNullable:!0},{type:"str",name:"cache_type_k",isNullable:!0},{type:"str",name:"cache_type_v",isNullable:!0},{type:"bool",name:"kv_unified",isNullable:!0},{type:"bool",name:"flash_attn",isNullable:!0},{type:"bool",name:"swa_full",isNullable:!0},{type:"int",name:"n_ctx_checkpoints",isNullable:!0},{type:"int",name:"checkpoint_min_step",isNullable:!0},{type:"str",name:"chat_template",isNullable:!0},{type:"bool",name:"jinja",isNullable:!0},{type:"arr_str",name:"default_template_kwargs_keys",isNullable:!0},{type:"arr_str",name:"default_template_kwargs_vals",isNullable:!0},{type:"bool",name:"reasoning",isNullable:!0},{type:"int",name:"image_min_tokens",isNullable:!0},{type:"int",name:"image_max_tokens",isNullable:!0},{type:"bool",name:"warmup",isNullable:!0},{type:"bool",name:"no_kv_offload",isNullable:!0},{type:"bool",name:"mmproj_offload",isNullable:!0},{type:"bool",name:"cont_batching",isNullable:!0},{type:"int",name:"n_keep",isNullable:!0},{type:"bool",name:"ctx_shift",isNullable:!0},{type:"bool",name:"cache_idle_slots",isNullable:!0},{type:"int",name:"n_cache_reuse",isNullable:!0},{type:"arr_str",name:"lora_paths",isNullable:!0},{type:"arr_float",name:"lora_scales",isNullable:!0},{type:"bool",name:"lora_init_without_apply",isNullable:!0},{type:"str",name:"spec_draft_model",isNullable:!0},{type:"int",name:"spec_draft_ngl",isNullable:!0},{type:"int",name:"spec_draft_n_max",isNullable:!0},{type:"int",name:"spec_draft_n_min",isNullable:!0},{type:"float",name:"spec_draft_p_min",isNullable:!0},{type:"int",name:"spec_draft_threads",isNullable:!0},{type:"int",name:"spec_draft_threads_batch",isNullable:!0},{type:"str",name:"spec_type",isNullable:!0},{type:"int",name:"spec_ngram_simple_size_n",isNullable:!0},{type:"int",name:"spec_ngram_simple_size_m",isNullable:!0},{type:"int",name:"spec_ngram_simple_min_hits",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_min",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_max",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_match",isNullable:!0},{type:"arr_str",name:"kv_overrides_keys",isNullable:!0},{type:"arr_str",name:"kv_overrides_vals",isNullable:!0},{type:"int",name:"reasoning_budget_tokens",isNullable:!0},{type:"str",name:"reasoning_budget_message",isNullable:!0},{type:"str",name:"reasoning_format",isNullable:!0},{type:"bool",name:"skip_chat_parsing",isNullable:!0},{type:"bool",name:"prefill_assistant",isNullable:!0}]},load_res:{name:"load_res",structName:"glue_msg_load_res",className:"GlueMsgLoadRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"n_rpc_workers",isNullable:!1},{type:"int",name:"n_ctx",isNullable:!1},{type:"int",name:"n_batch",isNullable:!1},{type:"int",name:"n_ubatch",isNullable:!1},{type:"int",name:"n_vocab",isNullable:!1},{type:"int",name:"n_ctx_train",isNullable:!1},{type:"int",name:"n_embd",isNullable:!1},{type:"int",name:"n_layer",isNullable:!1},{type:"arr_str",name:"metadata_key",isNullable:!1},{type:"arr_str",name:"metadata_val",isNullable:!1},{type:"int",name:"token_bos",isNullable:!1},{type:"int",name:"token_eos",isNullable:!1},{type:"int",name:"token_eot",isNullable:!1},{type:"arr_int",name:"list_tokens_eog",isNullable:!1},{type:"bool",name:"add_bos_token",isNullable:!1},{type:"bool",name:"add_eos_token",isNullable:!1},{type:"bool",name:"has_encoder",isNullable:!1},{type:"int",name:"token_decoder_start",isNullable:!1},{type:"str",name:"media_marker",isNullable:!1},{type:"bool",name:"has_image_input",isNullable:!1},{type:"bool",name:"has_audio_input",isNullable:!1},{type:"bool",name:"has_video_input",isNullable:!1},{type:"bool",name:"has_audio_output",isNullable:!1},{type:"bool",name:"has_chat",isNullable:!1},{type:"bool",name:"has_audio_stream",isNullable:!1},{type:"bool",name:"has_live_asr",isNullable:!1},{type:"bool",name:"has_audio_duplex",isNullable:!1},{type:"int",name:"audio_input_rate",isNullable:!1},{type:"int",name:"audio_output_rate",isNullable:!1},{type:"int",name:"audio_output_channels",isNullable:!1},{type:"arr_str",name:"audio_voices",isNullable:!1}]},cmpl_req:{name:"cmpl_req",structName:"glue_msg_completion_req",className:"GlueMsgCompletionReq",fields:[{type:"bool",name:"is_chat",isNullable:!1},{type:"bool",name:"is_asr",isNullable:!1},{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},cmpl_res:{name:"cmpl_res",structName:"glue_msg_completion_res",className:"GlueMsgCompletionRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},embd_req:{name:"embd_req",structName:"glue_msg_embedding_req",className:"GlueMsgEmbeddingReq",fields:[{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},embd_res:{name:"embd_res",structName:"glue_msg_embedding_res",className:"GlueMsgEmbeddingRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rrnk_req:{name:"rrnk_req",structName:"glue_msg_rerank_req",className:"GlueMsgRerankReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},rrnk_res:{name:"rrnk_res",structName:"glue_msg_rerank_res",className:"GlueMsgRerankRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},sys1_req:{name:"sys1_req",structName:"glue_msg_systemone_req",className:"GlueMsgSystemoneReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},sys1_res:{name:"sys1_res",structName:"glue_msg_systemone_res",className:"GlueMsgSystemoneRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},tts__req:{name:"tts__req",structName:"glue_msg_tts_req",className:"GlueMsgTtsReq",fields:[{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},tts__res:{name:"tts__res",structName:"glue_msg_tts_res",className:"GlueMsgTtsRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rtst_req:{name:"rtst_req",structName:"glue_msg_realtime_start_req",className:"GlueMsgRealtimeStartReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},rtst_res:{name:"rtst_res",structName:"glue_msg_realtime_start_res",className:"GlueMsgRealtimeStartRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rtsd_req:{name:"rtsd_req",structName:"glue_msg_realtime_send_req",className:"GlueMsgRealtimeSendReq",fields:[{type:"int",name:"req_id",isNullable:!1},{type:"str",name:"data_json",isNullable:!1}]},rtsd_res:{name:"rtsd_res",structName:"glue_msg_realtime_send_res",className:"GlueMsgRealtimeSendRes",fields:[{type:"bool",name:"success",isNullable:!1}]},gres_req:{name:"gres_req",structName:"glue_msg_get_result_req",className:"GlueMsgGetResultReq",fields:[{type:"int",name:"req_id",isNullable:!1}]},gres_res:{name:"gres_res",structName:"glue_msg_get_result_res",className:"GlueMsgGetResultRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"bool",name:"has_more",isNullable:!1},{type:"bool",name:"is_error",isNullable:!1},{type:"str",name:"data_json",isNullable:!1},{type:"raw",name:"data_raw",isNullable:!1}]},cncl_req:{name:"cncl_req",structName:"glue_msg_cancel_req",className:"GlueMsgCancelReq",fields:[{type:"int",name:"req_id",isNullable:!1}]},cncl_res:{name:"cncl_res",structName:"glue_msg_cancel_res",className:"GlueMsgCancelRes",fields:[{type:"bool",name:"success",isNullable:!1}]},slsv_req:{name:"slsv_req",structName:"glue_msg_slot_save_req",className:"GlueMsgSlotSaveReq",fields:[{type:"int",name:"id_slot",isNullable:!1}]},slsv_res:{name:"slsv_res",structName:"glue_msg_slot_save_res",className:"GlueMsgSlotSaveRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"n_tokens",isNullable:!1},{type:"raw",name:"data",isNullable:!1}]},slrs_req:{name:"slrs_req",structName:"glue_msg_slot_restore_req",className:"GlueMsgSlotRestoreReq",fields:[{type:"int",name:"id_slot",isNullable:!1},{type:"raw",name:"data",isNullable:!1}]},slrs_res:{name:"slrs_res",structName:"glue_msg_slot_restore_res",className:"GlueMsgSlotRestoreRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"n_tokens",isNullable:!1}]},tokn_req:{name:"tokn_req",structName:"glue_msg_tokenize_req",className:"GlueMsgTokenizeReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},tokn_res:{name:"tokn_res",structName:"glue_msg_tokenize_res",className:"GlueMsgTokenizeRes",fields:[{type:"str",name:"data_json",isNullable:!1}]},dtkn_req:{name:"dtkn_req",structName:"glue_msg_detokenize_req",className:"GlueMsgDetokenizeReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},dtkn_res:{name:"dtkn_res",structName:"glue_msg_detokenize_res",className:"GlueMsgDetokenizeRes",fields:[{type:"str",name:"data_json",isNullable:!1}]},tbop_req:{name:"tbop_req",structName:"glue_msg_test_backend_ops_req",className:"GlueMsgTestBackendOpsReq",fields:[{type:"arr_str",name:"args",isNullable:!1}]},tbop_res:{name:"tbop_res",structName:"glue_msg_test_backend_ops_res",className:"GlueMsgTestBackendOpsRes",fields:[{type:"int",name:"retcode",isNullable:!1},{type:"bool",name:"success",isNullable:!1}]}},te=new Uint8Array([71,76,85,69]),Re=0,Ft=1,Lt=2,Dt=3,qt=4,Ot=5,Wt=6,zt=7,jt=8,Gt=9,$t=10,ct={str:qt,int:Lt,float:Dt,bool:Ft,raw:Ot,arr_str:Gt,arr_int:zt,arr_float:jt,arr_bool:Wt,arr_raw:$t,null:Re};function Bt(t){let e=0;const r=new DataView(t.buffer),n=()=>{const g=r.getUint32(e,!0);return e+=4,g},s=()=>{const g=r.getInt32(e,!0);return e+=4,g},a=()=>{const g=r.getFloat32(e,!0);return e+=4,g},l=()=>n()!==0,o=g=>{const v=g??n(),I=new TextDecoder().decode(t.slice(e,e+v));return e+=v,I},i=()=>{const g=n(),v=t.slice(e,e+g);return e+=g,v},c=g=>{const v=n(),I=new Array(v);for(let F=0;F<v;F++)I[F]=g();return I},f=()=>null,p=g=>{switch(g.type){case"str":return o();case"int":return s();case"float":return a();case"bool":return l();case"raw":return i();case"arr_str":return c(o);case"arr_int":return c(s);case"arr_float":return c(a);case"arr_bool":return c(l);case"arr_raw":return c(i);case"null":return f()}},w=t[0]===te[0]&&t[1]===te[1]&&t[2]===te[2]&&t[3]===te[3];if(e+=4,!w)throw new Error("Invalid magic number");if(n()!==ot)throw new Error("Invalid version number");const u=o(8),M=it[u];if(!M)throw new Error(`Unknown message name: ${u}`);const k={_name:u};for(const g of M.fields){const v=n();if(v===Re){if(!g.isNullable)throw new Error(`${u}: Expect field ${g.name} to be non-nullable`);k[g.name]=null;continue}if(v!==ct[g.type])throw new Error(`${u}: Expect field ${g.name} to have type ${g.type}`);k[g.name]=p(g)}return k}function Ht(t){const e=it[t._name];if(!e)throw new Error(`Unknown message name: ${t._name}`);const r=[],n=h=>{const u=new ArrayBuffer(4);new DataView(u).setUint32(0,h,!0),r.push(new Uint8Array(u))},s=h=>{const u=new ArrayBuffer(4);new DataView(u).setInt32(0,h,!0),r.push(new Uint8Array(u))},a=h=>{const u=new ArrayBuffer(4);new DataView(u).setFloat32(0,h,!0),r.push(new Uint8Array(u))},l=h=>{n(h?1:0)},o=h=>{const u=new TextEncoder().encode(h);n(u.byteLength),r.push(u)},i=h=>{n(h.byteLength),r.push(h)},c=(h,u)=>{n(h.length);for(const M of h)u(M)};r.push(te),n(ot);{const h=new TextEncoder().encode(t._name);r.push(h)}for(const h of e.fields){const u=t[h.name];if(!h.isNullable&&u==null)throw new Error(`${t._name}: Expect field ${h.name} to be non-nullable`);if(u==null){n(Re);continue}switch(n(ct[h.type]),h.type){case"str":o(u);break;case"int":s(u);break;case"float":a(u);break;case"bool":l(u);break;case"raw":i(u);break;case"arr_str":c(u,o);break;case"arr_int":c(u,s);break;case"arr_float":c(u,a);break;case"arr_bool":c(u,l);break;case"arr_raw":c(u,i);break}}const f=r.reduce((h,u)=>h+u.byteLength,0),p=new Uint8Array(f);let w=0;for(const h of r)p.set(h,w),w+=h.byteLength;return p}new TextDecoder;var Te=/-(\d{5})-of-(\d{5})\.gguf(?:\?.*)?$/,Ue=t=>{const e=t.match(Te);return e?{baseURL:t.replace(Te,""),current:parseInt(e[1]),total:parseInt(e[2])}:{baseURL:t,current:1,total:1}},Jt=t=>{t.every(r=>!!r.name)&&t.length>1&&t.sort((n,s)=>{const a=Ue(n.name),l=Ue(s.name);return a.current-l.current})},Yt=t=>new Promise(e=>setTimeout(e,t)),Ie=t=>typeof document>"u"?new URL(t,self.location.href).href:new URL(t,document.baseURI).href,Fe=(t,e)=>Array(Math.max(e-String(t).length+1,0)).join("0")+t,he=t=>t.reduce((e,r)=>e+r,0),ce=t=>!!(t!=null&&t.startsWith),dt="mmproj.gguf",ut="draft.gguf",Le=t=>d(void 0,null,function*(){let e;try{e=yield Tt(t)}catch{return{role:"model"}}if(e.arch==="clip")return{role:"mmproj"};if(e.type==="adapter")return{role:"lora"};if(e.arch==="dflash")return{role:"draft",spec_type:"draft-dflash"};if(e.arch==="eagle3")return{role:"draft",spec_type:"draft-eagle3"};if(e.splitCount<=1){const r=new Set,n=new Set;for(const s of e.tensorNames){const a=s.match(/^blk\.(\d+)\.(nextn\.)?/);a&&(r.add(a[1]),a[2]&&n.add(a[1]))}if(n.size>0&&[...r].every(s=>n.has(s)))return{role:"draft",spec_type:"draft-mtp"}}return{role:"model"}}),Vt=(t,e,...r)=>d(void 0,[t,e,...r],function*(n,s,a=[]){const l=[];let o=null,i=null;const c=[...a],f=(k,g)=>{if(i)throw new Error("More than one speculative draft model is given");i={blob:k,spec_type:g}};if(s){const k=yield Le(s);f(s,k.role==="draft"?k.spec_type:"draft-simple")}for(const k of n){const g=yield Le(k);if(g.role==="mmproj"){if(o)throw new Error("More than one mmproj file is given");o=k}else g.role==="lora"?c.push(k):g.role==="draft"?f(k,g.spec_type):l.push(k)}if(l.length===0)throw new Error("No model file is given");l.length===1&&l.splice(0,1,...yield It(l[0])),Jt(l);const p=l.map((k,g)=>({blob:k,name:`model-${Fe(g+1,5)}-of-${Fe(l.length,5)}.gguf`})),w=o?{blob:o,name:dt}:null,h=i,u=h?{blob:h.blob,name:ut,spec_type:h.spec_type}:null,M=c.map((k,g)=>({blob:k,name:`lora-${g+1}.gguf`}));return{llm:p,mmproj:w,draft:u,loras:M,all:[...p,...w?[w]:[],...u?[{blob:u.blob,name:u.name}]:[],...M]}}),De=()=>(t=>d(void 0,null,function*(){try{return typeof MessageChannel<"u"&&new MessageChannel().port1.postMessage(new SharedArrayBuffer(1)),WebAssembly.validate(t)}catch{return!1}}))(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,5,4,1,3,1,1,10,11,1,9,0,65,0,254,16,2,0,26,11])),Kt=()=>d(void 0,null,function*(){return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,8,1,6,0,6,64,25,11,11]))}),Qt=()=>d(void 0,null,function*(){return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))}),ie=()=>!!WebAssembly.Suspending,qe=()=>!!navigator.gpu,ht=()=>WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,0,253,15,65,0,253,15,253,128,2,11])),Xt=()=>d(void 0,null,function*(){if(!(yield Kt()))throw new Error("WebAssembly runtime does not support exception handling");if(!(yield Qt()))throw new Error("WebAssembly runtime does not support SIMD")}),fe=()=>!!navigator.userAgent.match(/Firefox\/([0-9\.]+)(?:\s|$)/),Zt=/^.*\.gguf(?:\?.*)?$/,en=t=>Zt.test(t),ft=()=>!!navigator.userAgent.match(/Version\/([0-9\._]+).*Mobile.*Safari.*/),mt=t=>{const e=URL.createObjectURL(ce(t)?new Blob([t],{type:"text/javascript"}):t);return new Worker(e,{type:"module"})},tn=t=>(...e)=>{let r=[],n,s;return r.push(new Promise((a,l)=>{n=a,s=l})),t(...e,(a,l,o)=>{if(o){s(o);return}n([a,l]),r.push(new Promise((i,c)=>{n=i,s=c}))}),(function(){return Se(this,null,function*(){let a;for(let l=0,o=!1;!o;l++)[a,o]=yield new Y(r[l]),delete r[l],a!==void 0&&(yield a)})})()},Ae=t=>ie()||t,nn=()=>!ie()||!ht(),Oe=16,me={autoMinSize:2.5*1024*1024*1024,mainMemMax:3584,singleThreadMemMax:4096},pe="b13358-08c00f2",rn=`// Start the main llama.cpp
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
// MODEL FILES
//////////////////////////////////////////////////////////////

// name -> { size, blob }. The worker has the blob only without async read, see _wllama_js_file_read_sync
const fsFiles = {};

// Called from EM_JS stub in cpp/wllama-patch.cpp, returns -1 if there is no such file
const _wllama_js_file_size = (path) =>
  fsFiles[_stripModelsPrefix(path)]?.size ?? -1;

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

// Called from EM_JS stub in cpp/wllama-patch.cpp. Without async read (no JSPI, not compat), the wasm cannot wait for the main thread,
// so the worker reads the Blob itself. Returns the number of bytes read, or -1 on error
const _wllama_js_file_read_sync = (path, offset, req_size, out_ptr) => {
  const name = _stripModelsPrefix(path);
  try {
    const reader = new FileReaderSync();
    const blob = fsFiles[name].blob;
    let total = 0;
    while (total < req_size) {
      const pos = offset + total;
      const size = Math.min(READ_CHUNK, req_size - total);
      const bytes = new Uint8Array(
        reader.readAsArrayBuffer(blob.slice(pos, pos + size))
      );
      getHeapU8().set(bytes, out_ptr + total);
      total += bytes.length;
      if (bytes.length < size) break; // end of file
    }
    return total;
  } catch (err) {
    msg({ verb: 'console.error', args: [\`Cannot read \${name}: \${err}\`] });
    return -1;
  }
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

  if (verb === 'fs.add') {
    const [argFilename, argSize, argBlob, argOpfsPath] = args;
    fsFiles[argFilename] = { size: argSize, blob: argBlob };
    if (argOpfsPath) {
      opfsFiles[argFilename] = {
        path: argOpfsPath,
        size: argSize,
        access: null,
        failed: false,
      };
    }
    msg({ callbackId, result: null });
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
`,sn=`let accessHandle;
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
`,an=`// Firefox resolves WebGPU promises (onSubmittedWorkDone, mapAsync) only on a 100 ms timer: https://bugzilla.mozilla.org/show_bug.cgi?id=1870699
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
`,We=`// transport for ggml-rpc between wasm instances, see cpp/wllama-rpc-transport.cpp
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
`,pt=new WeakMap,ln=t=>pt.get(t),on=class{isSupported(){var t;return typeof navigator<"u"&&"storage"in navigator&&!!((t=navigator.storage)!=null&&t.getDirectory)}read(t){return d(this,null,function*(){try{const n=yield(yield(yield re()).getFileHandle(t)).getFile();return pt.set(n,[_t,t]),n}catch{return null}})}write(t,e,r,n=0){return d(this,null,function*(){const s=yield ze(t,n),a=e.getReader();try{for(;;){const{done:l,value:o}=yield a.read();if(l)break;yield s.write(o)}}finally{yield s.close()}})}canWriteAt(){return!0}openWriter(t,e){return d(this,null,function*(){const r=yield ze(t,e);let n=Promise.resolve();const s=a=>n=n.then(a,a);return{write:(a,l)=>s(()=>r.writeAt(a,l)),close:()=>s(()=>r.close())}})}getSize(t){return d(this,null,function*(){try{return(yield(yield(yield re()).getFileHandle(t)).getFile()).size}catch{return-1}})}list(){return d(this,null,function*(){const t=yield re(),e=[];try{for(var r=et(t.entries()),n,s,a;n=!(s=yield r.next()).done;n=!1){const[l,o]=s.value;if(o.kind==="file"){const i=yield o.getFile();e.push({key:l,size:i.size})}}}catch(l){a=[l]}finally{try{n&&(s=r.return)&&(yield s.call(r))}finally{if(a)throw a[0]}}return e})}delete(t){return d(this,null,function*(){try{yield(yield re()).removeEntry(t)}catch(e){if((e==null?void 0:e.name)!=="NotFoundError")throw e}})}},_t="cache";function re(){return d(this,null,function*(){return(yield navigator.storage.getDirectory()).getDirectoryHandle(_t,{create:!0})})}function ze(t,e){return d(this,null,function*(){const r=mt(sn);let n,s;r.onmessage=l=>{l.data.ok?n(null):l.data.err&&s(l.data.err)},r.onerror=l=>{var o;return s==null?void 0:s((o=l.message)!=null?o:l)};const a=l=>new Promise((o,i)=>{n=o,s=i,r.postMessage(l,ft()?void 0:{transfer:"buf"in l&&l.buf?[l.buf.buffer]:[]})});return yield a({action:"open",filename:t,offset:e}),{write:l=>a({action:"write",buf:l}),writeAt:(l,o)=>a({action:"write-at",buf:o,pos:l}),close:()=>d(this,null,function*(){yield a({action:"close"}),r.terminate()})}})}var cn="fs.read_req",je="wllama_js",dn=`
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
`,_e=class{constructor(t,e,r,n){m(this,"resources"),m(this,"logger"),m(this,"suppressNativeLog"),m(this,"taskQueue",[]),m(this,"taskId",1),m(this,"resultQueue",[]),m(this,"busy",!1),m(this,"exited",!1),m(this,"failure"),m(this,"exitCtrl",new AbortController),m(this,"worker"),m(this,"multiThread"),m(this,"nbThread"),m(this,"useAsyncFile"),m(this,"fileBlobs",new Map),this.resources=t,this.nbThread=e,this.multiThread=e>0,this.logger=n,this.suppressNativeLog=r,this.useAsyncFile=Ae(t.compat)}compileWasm(){return d(this,null,function*(){const t=this.resources.wasmPath,e=()=>fetch(t,{credentials:"same-origin",signal:this.exitCtrl.signal});if(typeof WebAssembly.compileStreaming=="function")try{return yield WebAssembly.compileStreaming(e())}catch(n){this.throwIfExited(),this.logger.warn(`wasm streaming compile failed: ${n}; falling back to ArrayBuffer instantiation`)}const r=yield e();if(!r.ok)throw new Error(`Failed to fetch wasm from ${t}`);return yield WebAssembly.compile(yield r.arrayBuffer())})}getModuleCode(t){return d(this,null,function*(){let e;if(this.resources.jsPath)if(this.resources.jsPath.code)e=this.resources.jsPath.code;else if(ce(this.resources.jsPath)){const r=yield fetch(this.resources.jsPath,{signal:this.exitCtrl.signal});if(!r.ok)throw new Error(`Failed to fetch worker code from ${this.resources.jsPath}`);e=yield r.text()}else throw new Error("No JS code provided for worker");else return this.getEmbeddedModuleCode(t);return e.includes("var Module")?e:(this.logger.warn('The worker JS has no emscripten code, using the JS embedded in the wasm file. The "worker" option of setCompat() is no longer needed.'),this.getEmbeddedModuleCode(t))})}getEmbeddedModuleCode(t){const e=WebAssembly.Module.customSections(t,je);if(e.length===0)throw new Error(`The wasm file "${this.resources.wasmPath}" does not contain the JS code ("${je}" section). Make sure the wasm file comes from the same version of wllama.`);return new TextDecoder().decode(e[0])}throwIfExited(){if(this.exited)throw new _("The model was unloaded","model_not_loaded")}moduleInit(t,e){return d(this,null,function*(){let r,n;try{r=yield this.compileWasm(),n=dn+(yield this.getModuleCode(r))}catch(i){throw this.throwIfExited(),i}this.throwIfExited(),this.resources.noWebGPU&&(n='try{Object.defineProperty(WorkerNavigator.prototype,"gpu",{get:()=>({requestAdapter:async()=>null})});}catch(e){}'+n);let s=n.replace("var Module","var ___Module");const a={pathConfig:{"wllama.wasm":this.resources.wasmPath},nbThread:this.nbThread,compat:this.resources.compat},l=[`const RUN_OPTIONS = ${JSON.stringify(a)};`,an,`function wModuleInit() { ${s}; return Module; }`,We,rn].join(`;

`);this.worker=mt(l),this.worker.onmessage=this.onRecvMsg.bind(this),this.worker.onerror=i=>{const c=typeof i.message=="string"&&i.message?i.message:"Wllama worker failed";this.abort(c,""),this.logger.error(i)};const o=yield this.pushTask({verb:"module.init",args:[new Blob([We,`;
`,n],{type:"text/javascript"}),this.useAsyncFile,r,e],callbackId:this.taskId++});for(const i of t)yield this.fileAdd(i.name,i.blob.size,this.useAsyncFile?void 0:i.blob,this.useAsyncFile?ln(i.blob):void 0),this.useAsyncFile&&this.fileBlobs.set(i.name,i.blob);return o})}wllamaStart(){return d(this,null,function*(){const t=yield this.pushTask({verb:"wllama.start",args:[],callbackId:this.taskId++});return this.parseResult(t)})}wllamaAction(t,e){return d(this,null,function*(){const r=Ht(e),n=yield this.pushTask({verb:"wllama.action",args:[t,r],callbackId:this.taskId++}),s=Bt(n);if(s._name==="erro_evt")throw new _(s.message,"inference_error");return s})}wllamaExit(){return d(this,null,function*(){this.worker&&this.worker.terminate(),this.exited=!0,this.exitCtrl.abort(),this.rejectAll(new _("The model was unloaded","model_not_loaded"))})}rpcServe(t,e){return d(this,null,function*(){yield this.pushTask({verb:"rpc.serve",args:[t,e],callbackId:this.taskId++})})}wllamaDebug(){return d(this,null,function*(){const t=yield this.pushTask({verb:"wllama.debug",args:[],callbackId:this.taskId++});return JSON.parse(t)})}fileAdd(t,e,r,n){return d(this,null,function*(){yield this.pushTask({verb:"fs.add",args:[t,e,r,n],callbackId:this.taskId++})})}fileReadResponse(t,e,r){return d(this,null,function*(){try{const n=this.fileBlobs.get(t);if(!n)throw new Error(`blob not found for name="${t}"`);const a=yield n.slice(e,e+r).arrayBuffer();this.worker.postMessage({verb:"fs.read_res",args:[a]},{transfer:[a]})}catch(n){this.logger.error("fileReadResponse failed, terminating worker:",n),this.abort(`File read failed: ${n}`,n.stack||"")}})}parseResult(t){const e=JSON.parse(t);if(e&&e.error)throw new Ve("Unknown error, please see console.log","");return e}pushTask(t,e){return new Promise((r,n)=>{if(this.exited){n(new _("The model was unloaded","model_not_loaded"));return}if(this.failure){n(this.failure);return}this.taskQueue.push({resolve:r,reject:n,param:t,buffers:e}),this.runTaskLoop()})}runTaskLoop(){return d(this,null,function*(){var t;if(!this.busy){for(this.busy=!0;;){const e=this.taskQueue.shift();if(!e)break;this.resultQueue.push(e),this.worker.postMessage(e.param,ft()?void 0:{transfer:(t=e.buffers)!=null?t:[]})}this.busy=!1}})}onRecvMsg(t){if(!t.data)return;const{verb:e,args:r}=t.data;if(e&&e.startsWith("console.")){if(this.suppressNativeLog)return;e.endsWith("debug")&&this.logger.debug(...r),e.endsWith("log")&&this.logger.log(...r),e.endsWith("warn")&&this.logger.warn(...r),e.endsWith("error")&&this.logger.error(...r);return}else if(e==="signal.abort"){const[l,o,i,c]=r;let p=(typeof o=="string"?o:typeof(o==null?void 0:o.message)=="string"?o.message:"Wllama runtime aborted").replace("Build with -sASSERTIONS for more info.",""),w=typeof i=="string"?i:"";l==="abort"&&(p=`(ABORT) ${p}`,w=w.replace(/\|/g,`
`)),this.abort(p,w,l!=="exception");try{c&&this.logger.error(c),this.logger.error(`Stack trace (${l}):
`+w)}catch{}return}if(e===cn){const[l,o,i]=r;this.fileReadResponse(l,o,i).catch(()=>{});return}const{callbackId:n,result:s,err:a}=t.data;if(n){const l=this.resultQueue.findIndex(o=>o.param.callbackId===n);if(l!==-1){const o=this.resultQueue.splice(l,1)[0];a?o.reject(a):o.resolve(s)}else this.logger.error(`Cannot find waiting task with callbackId = ${n}`)}}abort(t,e,r=!0){var n,s;const a=new Ve(t.length==0?"(unknown error)":t,e);r&&((n=this.worker)==null||n.terminate(),this.worker=void 0,(s=this.failure)!=null||(this.failure=a)),this.rejectAll(a)}rejectAll(t){for(this.busy=!1;this.resultQueue.length>0;){const e=this.resultQueue.pop();if(!e)break;e.reject(t)}for(;this.taskQueue.length>0;){const e=this.taskQueue.pop();if(!e)break;e.reject(t)}}},Me="https://huggingface.co",un=["Q4_K_M","Q8_0"];function hn(t,e){return d(this,null,function*(){var r;const n=`${Me}/api/models/${t}/tree/main?recursive=true`,s={Accept:"application/json"};e&&(s.Authorization=`Bearer ${e}`);const a=yield fetch(n,{headers:s});if(!a.ok){let l=a.statusText;try{l=(r=(yield a.json()).error)!=null?r:l}catch{}throw new Error(`HF API error (${a.status}): ${l}`)}return a.json()})}function ge(t,e){const r=e.match(/^(.+)-(\d{5})-of-(\d{5})\.gguf$/i);if(!r)return e;const n=`${r[1]}-00001-of-${r[3]}.gguf`;return t.some(s=>s.path===n)?n:e}function Ge(t,e,r){const n=t.filter(s=>{if(s.type!=="file"||!s.path.toLowerCase().endsWith(".gguf"))return!1;const a=s.path.toLowerCase().includes("mmproj");return r?a:!a});if(n.length===0)return null;if(e){const s=e.toUpperCase(),a=n.find(l=>l.path.toUpperCase().includes(s));return a?ge(n,a.path):null}for(const s of un){const a=n.find(l=>l.path.toUpperCase().includes(s));if(a)return ge(n,a.path)}return ge(n,n[0].path)}function fn(t){return d(this,null,function*(){const{repo:e,file:r,quant:n,mmprojFile:s,mmprojQuant:a,hfToken:l}=t,i=!r||a!==void 0&&!s?yield hn(e,l):[],c=r??Ge(i,n,!1);if(!c)throw new Error(`No GGUF file found in repo "${e}"`);const f={url:`${Me}/${e}/resolve/main/${c}`};if(s||a!==void 0){const p=s??Ge(i,a,!0);p&&(f.mmprojUrl=`${Me}/${e}/resolve/main/${p}`)}if(l){const p=new URLSearchParams({token:l});f.url+=`?${p}`,f.mmprojUrl&&(f.mmprojUrl+=`?${p}`)}return f})}function mn(t,e,r){return d(this,null,function*(){if(r==null||r.throwIfAborted(),!t.includes("/resolve/"))return;const n=t.replace("/resolve/","/raw/");try{const a=(yield fetch(n,{headers:e,signal:r??null}).then(l=>l.text())).match(/^oid sha256:([0-9a-f]{64})$/m);return a?a[1]:void 0}catch{r==null||r.throwIfAborted();return}})}function we(t){return{algorithm:"SHA-256",value:t}}var pn=class{constructor(){m(this,"notAllowed",!1)}isSupported(){var t;return!this.notAllowed&&typeof navigator<"u"&&typeof((t=navigator.crossOriginStorage)==null?void 0:t.getFileHandle)=="function"}read(t){return d(this,null,function*(){try{return(yield navigator.crossOriginStorage.getFileHandle(we(t))).getFile()}catch(e){return this.checkNotAllowed(e),null}})}write(t,e){return d(this,null,function*(){const n=yield(yield navigator.crossOriginStorage.getFileHandle(we(t),{create:!0,origins:"*"}).catch(a=>{throw this.checkNotAllowed(a),a})).createWritable(),s=e.getReader();try{for(;;){const{done:a,value:l}=yield s.read();if(a)break;yield n.write(l)}}finally{yield n.close()}})}getSize(t){return d(this,null,function*(){try{return(yield(yield navigator.crossOriginStorage.getFileHandle(we(t))).getFile()).size}catch(e){return this.checkNotAllowed(e),-1}})}checkNotAllowed(t){(t==null?void 0:t.name)==="NotAllowedError"&&(this.notAllowed=!0)}list(){return d(this,null,function*(){throw new Error("not implemented")})}delete(t){return d(this,null,function*(){throw new Error("not implemented")})}},_n=class{constructor(){m(this,"cos",new pn),m(this,"priv",new on)}isSupported(){return this.priv.isSupported()}read(t,e){return d(this,null,function*(){if(e!=null&&e.sha256&&this.cos.isSupported()){const r=yield this.cos.read(e.sha256);if(r)return r}return this.priv.read(t)})}write(t,e,r,n=0){return d(this,null,function*(){if(r!=null&&r.sha256&&this.cos.isSupported()){if(n>0)throw new Error("COS backend cannot write at an offset");try{yield this.cos.write(r.sha256,e);return}catch(s){if(this.cos.isSupported())throw s}}yield this.priv.write(t,e,void 0,n)})}canWriteAt(t){return!(t!=null&&t.sha256&&this.cos.isSupported())}openWriter(t,e,r){if(!this.canWriteAt(r))throw new Error("COS backend cannot write at an offset");return this.priv.openWriter(t,e)}getSize(t,e){return d(this,null,function*(){if(e!=null&&e.sha256&&this.cos.isSupported()){const r=yield this.cos.getSize(e.sha256);if(r!==-1)return r}return this.priv.getSize(t)})}list(){return d(this,null,function*(){return this.priv.list()})}delete(t){return d(this,null,function*(){return this.priv.delete(t)})}},H="__metadata__",ee="__partial__",gn=5,wn=4,ye={partsMinSize:64*1024*1024,partSize:32*1024*1024,savePrefixEvery:256*1024*1024},yn="polyfill_for_older_version";function se(t){if(t&&t.sha256)return{sha256:t.sha256}}var bn=class{constructor(t=[new _n]){m(this,"sb");for(const e of t)if(e.isSupported()){this.sb=e;return}throw new Error("No supported storage backend found")}getNameFromURL(t){return d(this,null,function*(){return ve(t,"")})}write(t,e,r){return d(this,null,function*(){yield this.sb.write(t,e),yield this.writeMetadata(t,r)})}download(t){return d(this,arguments,function*(e,r={}){var n,s,a,l,o,i,c,f,p,w,h,u,M,k,g,v,I,F,L,J,D;(n=r.signal)==null||n.throwIfAborted();const T=yield ve(e,""),$=yield mn(e,(s=r.headers)!=null?s:{},r.signal),W=$?{sha256:$}:void 0;let C=0,z="";const S=yield this.sb.getSize(T,W),P=(o=(l=(a=this.sb).canWriteAt)==null?void 0:l.call(a,W))!=null?o:!1;if(S!==-1){const B=yield this.readMetadata(T);if((B==null?void 0:B.originalURL)===e&&B.originalSize===S){const q=N(N({},B),(i=r.metadataAdditional)!=null?i:{});JSON.stringify(q)!==JSON.stringify(B)&&(yield this.writeMetadata(T,q));return}const A=B?null:yield this.readMetadata(`${ee}${T}`),K=Math.min((c=A==null?void 0:A.contiguous)!=null?c:S,S);if(P&&(A==null?void 0:A.originalURL)===e&&Je(A.etag)&&K<A.originalSize)C=K,z=A.etag;else{const q=yield fetch(e,N(N({method:"HEAD"},r.headers?{headers:r.headers}:{}),r.signal?{signal:r.signal}:{})),G=parseInt((f=q.headers.get("content-length"))!=null?f:"0",10),ne=He(q.headers.get("etag")),ue=(A==null?void 0:A.contiguous)===void 0||A.contiguous===G;if(G>0&&G===S&&ue){(p=r.signal)==null||p.throwIfAborted(),yield this.writeMetadata(T,N({originalURL:e,originalSize:G,etag:ne,sha256:$},(w=r.metadataAdditional)!=null?w:{}));return}(h=r.signal)==null||h.throwIfAborted(),yield this.sb.delete(T),yield this.sb.delete(`${H}${T}`)}}const j=(u=r.retries)!=null?u:gn,U=r.progressCallback;let E=0,b=0,y=0,R=C,x=C>0,V=C,de=P;const kt=Be(r.headers);for(;;){let B=!1;try{const A=yield fetch(e,N({headers:N(N({},kt),C>0||de?{Range:`bytes=${C}-`}:{})},r.signal?{signal:r.signal}:{}));if(A.status===416&&C>0){C=0,x=!1;continue}if(!A.ok||!A.body)throw new $e(`Failed to fetch ${e}: HTTP ${A.status}`);const K=(M=A.headers.get("etag"))!=null?M:"",q=be(A);if(C>0){if(!(A.status===206&&K===z&&(q==null?void 0:q.start)===C)&&(C=0,x=!1,A.status===206)){yield A.body.cancel();continue}}else if(A.status===206&&!q){if(yield A.body.cancel(),!de)throw new Error(`A partial response that cannot be checked: ${e}`);de=!1;continue}else if(A.status===206&&q&&q.start!==0)throw yield A.body.cancel(),new Error(`Wrong range from the server: ${e}`);z=K,E=A.status===206?(k=q==null?void 0:q.total)!=null?k:0:parseInt((g=A.headers.get("content-length"))!=null?g:"0",10),x=P&&Je(z)&&E>0,x&&C===0&&(yield this.sb.delete(T),yield this.writeMetadata(`${ee}${T}`,{originalURL:e,originalSize:E,etag:z})),b=C;const G=(v=r.connections)!=null?v:wn;if(x&&A.status===206&&G>1&&E-C>=ye.partsMinSize&&this.sb.openWriter){let Q=0;if(yield this.downloadParts({url:e,fileKey:T,hint:W,response:A,offset:C,total:E,etag:z,connections:G,options:r,onBytes:X=>{b+=X;const Z=Date.now();U&&Z-Q>100&&(Q=Z,U({loaded:b,total:E}))},onPrefix:X=>V=X}),U==null||U({loaded:b,total:E}),b<E)throw new Error(`Incomplete download: ${b} of ${E} bytes`);break}let ne=0;const ue=new TransformStream({transform(Q,X){if(b+=Q.byteLength,U){const Z=Date.now();Z-ne>100&&(ne=Z,U({loaded:b,total:E}))}X.enqueue(Q)},flush(){U==null||U({loaded:b,total:E||b})}});if((I=r.signal)==null||I.throwIfAborted(),B=!0,yield this.sb.write(T,A.body.pipeThrough(ue),W,C),E>0&&b<E)throw new Error(`Incomplete download: ${b} of ${E} bytes`);break}catch(A){if(A instanceof $e||((F=r.signal)==null?void 0:F.aborted)||(A==null?void 0:A.name)==="QuotaExceededError"||(A==null?void 0:A.name)==="NoModificationAllowedError")throw A;const q=x?yield this.sb.getSize(T,W):0,G=Math.min(q,B?b:V);if(V=G,G>R?(y=0,R=G):y++,j===0||y>j)throw A;C=Math.max(G,0),y>0&&(yield Yt(1e3*Et(2,y-1)),(L=r.signal)==null||L.throwIfAborted())}}const Ce=N({originalURL:e,originalSize:E||b,etag:He(z)},(J=r.metadataAdditional)!=null?J:{});$&&(Ce.sha256=$),(D=r.signal)==null||D.throwIfAborted(),yield this.writeMetadata(T,Ce),yield this.sb.delete(`${H}${ee}${T}`)})}downloadParts(t){return d(this,null,function*(){var e,r,n,s;const{url:a,fileKey:l,offset:o,total:i,etag:c}=t,f=ye.partSize,p=Math.ceil((i-o)/f),w=S=>[o+S*f,Math.min(i,o+(S+1)*f)];let h=Promise.resolve();const u=S=>h=h.then(()=>this.writeMetadata(`${ee}${l}`,{originalURL:a,originalSize:i,etag:c,contiguous:S}));yield u(o),t.onPrefix(o);const M=yield this.sb.openWriter(l,o,t.hint),k=new AbortController,g=()=>k.abort();(e=t.options.signal)==null||e.addEventListener("abort",g);const v=new Array(p).fill(!1);let I=0,F=o;const L=S=>d(this,null,function*(){for(v[S]=!0;I<p&&v[I];)I++;const P=Math.min(i,o+I*f);t.onPrefix(P),P-F>=ye.savePrefixEvery&&(F=P,yield u(P))}),J=(S,P,j)=>d(this,null,function*(){const U=S.getReader(),E=()=>U.cancel().catch(()=>{});k.signal.addEventListener("abort",E);let b=P;try{for(;b<j;){const{done:y,value:R}=yield U.read();if(y&&k.signal.aborted)throw new DOMException("Aborted","AbortError");if(y)throw new Error(`Incomplete part: ${b} of ${j} bytes`);const x=Math.min(R.byteLength,j-b);yield M.write(b,R.subarray(0,x)),b+=x,t.onBytes(x)}}finally{k.signal.removeEventListener("abort",E),U.cancel().catch(()=>{})}});let D=1;const T=()=>d(this,null,function*(){for(var S,P,j,U;D<p;){const E=D++,[b,y]=w(E),R=yield fetch(a,{headers:O(N({},Be(t.options.headers)),{Range:`bytes=${b}-${y-1}`}),signal:k.signal});if(R.status!==206||!R.body||((S=R.headers.get("etag"))!=null?S:"")!==c||((P=be(R))==null?void 0:P.start)!==b||((j=be(R))==null?void 0:j.total)!==i)throw(U=R.body)==null||U.cancel().catch(()=>{}),new Error(`The file changed on the server or the range is not supported: ${a}`);yield J(R.body,b,y),yield L(E)}}),W=[d(this,null,function*(){yield J(t.response.body,...w(0)),yield L(0),yield T()}),...Array.from({length:t.connections-1},T)].map(S=>S.catch(P=>{throw k.abort(),P})),C=yield Promise.allSettled(W);(r=t.options.signal)==null||r.removeEventListener("abort",g),yield M.close();const z=C.flatMap(S=>S.status==="rejected"?[S.reason]:[]);if(z.length>0)throw(n=t.options.signal)!=null&&n.aborted?t.options.signal.reason:(s=z.find(S=>(S==null?void 0:S.name)!=="AbortError"))!=null?s:z[0]})}open(t){return d(this,null,function*(){const e=se(yield this.getMetadata(t)),r=yield this.sb.read(t,e);if(r)return r;const n=yield ve(t,""),s=se(yield this.getMetadata(n));return this.sb.read(n,s)})}getSize(t){return d(this,null,function*(){const e=se(yield this.getMetadata(t));return this.sb.getSize(t,e)})}getMetadata(t){return d(this,null,function*(){const e=yield this.readMetadata(t);if(e)return e;const r=yield this.sb.getSize(t);return r>0?{etag:yn,originalSize:r,originalURL:""}:null})}readMetadata(t){return d(this,null,function*(){const e=yield this.sb.read(`${H}${t}`);if(!e)return null;try{return yield new Response(e).json()}catch{return null}})}list(){return d(this,null,function*(){const t=yield this.sb.list(),e={};for(const{key:n}of t)if(n.startsWith(H)){const s=yield this.sb.read(n);if(s){const a=yield new Response(s).json().catch(()=>null);e[n.slice(H.length)]=a}}const r=[];for(const{key:n,size:s}of t)n.startsWith(H)||r.push({name:n,size:s,metadata:e[n]||{originalSize:s,originalURL:"",etag:""}});for(const[n,s]of Object.entries(e)){const a=se(s);if(!a||r.some(o=>o.name===n))continue;const l=yield this.sb.getSize(n,a);l!==-1&&r.push({name:n,size:l,metadata:s})}return r})}clear(){return d(this,null,function*(){yield this.deleteMany(()=>!0)})}delete(t){return d(this,null,function*(){const e=yield this.getNameFromURL(t);yield this.deleteMany(r=>r.name===t||r.name===e)})}deleteMany(t){return d(this,null,function*(){const e=yield this.list();for(const r of e)t(r)&&(yield this.sb.delete(r.name),yield this.sb.delete(`${H}${r.name}`),yield this.sb.delete(`${H}${ee}${r.name}`))})}writeMetadata(t,e){return d(this,null,function*(){const r=new Blob([JSON.stringify(e)],{type:"text/plain"});yield this.sb.write(`${H}${t}`,r.stream())})}},gt=bn,$e=class extends Error{};function Be(t){return Object.fromEntries(Object.entries(t??{}).filter(([e])=>e.toLowerCase()!=="range"))}function He(t){return(t||"").replace(/[^A-Za-z0-9]/g,"")}function Je(t){return!!t&&!t.startsWith("W/")}function be(t){var e;const r=/^bytes (\d+)-\d+\/(\d+|\*)$/.exec((e=t.headers.get("content-range"))!=null?e:"");return r?{start:parseInt(r[1],10),total:r[2]==="*"?0:parseInt(r[2],10)}:null}function ve(t,e){return d(this,null,function*(){const r=yield crypto.subtle.digest("SHA-1",new TextEncoder().encode(t)),s=Array.from(new Uint8Array(r)).map(a=>a.toString(16).padStart(2,"0")).join("");return`${e}${s}_${t.split("/").pop()}`})}var vn=3,kn=(t=>(t.VALID="valid",t.INVALID="invalid",t.DELETED="deleted",t))(kn||{}),Ee=class{constructor(t,e,r,n,s={}){m(this,"modelManager"),m(this,"url"),m(this,"mmprojUrl"),m(this,"draftUrl"),m(this,"loraUrls"),m(this,"size"),m(this,"files");var a;this.modelManager=t,this.url=e,this.mmprojUrl=r,this.draftUrl=s.draftUrl,this.loraUrls=(a=s.loraUrls)!=null?a:[],n?(this.files=this.getAllFiles(n),this.size=he(this.files.map(l=>l.metadata.originalSize))):(this.files=[],this.size=0)}open(){return d(this,null,function*(){if(this.size===-1)throw new _("Model is deleted from the cache; Call ModelManager.downloadModel to re-download the model","load_error");const t=[];for(const e of this.files){const r=yield this.modelManager.cacheManager.open(e.name);if(!r)throw new Error(`Failed to open file ${e.name}; Hint: the model may be invalid, please refresh it`);t.push(r)}return t})}validate(){const t=this.getAllUrls().length;if(this.size===-1)return"deleted";if(this.size<16||this.files.length!==t)return"invalid";for(const e of this.files)if(!e.metadata||e.metadata.originalSize!==e.size)return"invalid";return"valid"}refresh(){return d(this,arguments,function*(t={}){var e;const r=this.getAllUrls(),n=r.map((c,f)=>({url:c,index:f}));this.modelManager.logger.debug("Downloading model files:",r);const s=(e=this.modelManager.params.parallelDownloads)!=null?e:vn,a=yield this.getTotalDownloadSize(r,t),l=[],o=()=>d(this,null,function*(){for(;n.length>0;){const c=n.shift();if(!c)break;yield this.modelManager.cacheManager.download(c.url,O(N({},t),{metadataAdditional:{originalURL:c.url,mmprojURL:this.mmprojUrl,draftURL:this.draftUrl,loraURLs:this.loraUrls.length?this.loraUrls:void 0},progressCallback:({loaded:f})=>{var p;l[c.index]=f,(p=t.progressCallback)==null||p.call(t,{loaded:he(l),total:a})}}))}}),i=[];for(let c=0;c<s;c++)i.push(o()),l.push(0);if(yield Promise.all(i),this.files=this.getAllFiles(yield this.modelManager.cacheManager.list()),this.files.length!==r.length)throw new Error(`Model file not found after download: ${this.url}`);this.size=this.files.reduce((c,f)=>c+f.metadata.originalSize,0)})}remove(){return d(this,null,function*(){this.files=this.getAllFiles(yield this.modelManager.cacheManager.list()),yield this.modelManager.cacheManager.deleteMany(t=>!!this.files.find(e=>e.name===t.name)),this.size=-1})}getAllUrls(){const t=[...wt.parseModelUrl(this.url)];return this.mmprojUrl&&t.push(this.mmprojUrl),this.draftUrl&&t.push(this.draftUrl),t.push(...this.loraUrls),[...new Set(t)]}getAllFiles(t){const e=[];for(const r of this.getAllUrls()){const n=t.find(s=>s.metadata.originalURL===r);n&&e.push(n)}return e}getTotalDownloadSize(t){return d(this,arguments,function*(e,r={}){var n;(n=r.signal)==null||n.throwIfAborted();const a=(yield Promise.all(e.map(l=>fetch(l,N(N({method:"HEAD"},r.headers?{headers:r.headers}:{}),r.signal?{signal:r.signal}:{}))))).map(l=>Number(l.headers.get("content-length")||"0"));return he(a)})}},wt=class yt{constructor(e={}){m(this,"cacheManager"),m(this,"params"),m(this,"logger"),this.cacheManager=e.cacheManager||new gt,this.params=e,this.logger=e.logger||console}static parseModelUrl(e){var r;if(Array.isArray(e))return e;const n=/-(\d{5})-of-(\d{5})\.gguf(?:\?.*)?$/,s=e.match(/\.gguf(\?.*)?$/),a=(r=s==null?void 0:s[1])!=null?r:"",l=e.match(n);if(!l)return[e];const o=e.replace(n,""),i=l[2];return Array.from({length:Number(i)},(f,p)=>(p+1).toString().padStart(5,"0")).map(f=>`${o}-${f}-of-${i}.gguf${a}`)}getModels(){return d(this,arguments,function*(e={}){var r;const n=yield this.cacheManager.list();let s=[];for(const a of n){if(!a.metadata.originalURL)continue;const l=yt.parseModelUrl(a.metadata.originalURL),o=a.metadata.mmprojURL,i=l.length===1||l[0]===a.metadata.originalURL,c=a.metadata.originalURL===a.metadata.draftURL||!!((r=a.metadata.loraURLs)!=null&&r.includes(a.metadata.originalURL));i&&!c&&s.push(new Ee(this,a.metadata.originalURL,o,n,{draftUrl:a.metadata.draftURL,loraUrls:a.metadata.loraURLs}))}return e.includeInvalid||(s=s.filter(a=>a.validate()==="valid")),s})}downloadModel(e){return d(this,arguments,function*(r,n={}){const s=ce(r)?{url:r}:r;if(!en(s.url))throw new _(`Invalid model URL: ${s.url}; URL must ends with ".gguf"`,"download_error");const a=new Ee(this,s.url,s.mmprojUrl,void 0,{draftUrl:s.draftUrl,loraUrls:s.loraUrls});return a.validate()!=="valid"&&(yield a.refresh(n)),a})}getModelOrDownload(e){return d(this,arguments,function*(r,n={}){var s;const a=yield this.getModels(),l=(i,c)=>i.length===c.length&&i.every((f,p)=>f===c[p]),o=a.find(i=>{var c;return i.url===r.url&&i.mmprojUrl===r.mmprojUrl&&i.draftUrl===r.draftUrl&&l(i.loraUrls,(c=r.loraUrls)!=null?c:[])});return o?((s=n.progressCallback)==null||s.call(n,{loaded:o.size,total:o.size}),o):this.downloadModel(r,n)})}clear(){return d(this,null,function*(){yield this.cacheManager.clear()})}},Nn=(t=>(t[t.DEBUG=1]="DEBUG",t[t.INFO=2]="INFO",t[t.WARN=3]="WARN",t[t.ERROR=4]="ERROR",t))(Nn||{}),Ye={wasm:"https://cdn.jsdelivr.net/npm/@wllama/wllama-compat@4.1.0/wasm/wllama.wasm"},On=O(N({},console),{debug:()=>{}}),_=class extends Error{constructor(t,e="unknown_error"){super(t),m(this,"type"),this.type=e}},ae=class extends Error{constructor(){super("Operation aborted"),m(this,"name","AbortError")}},Ve=class extends Error{constructor(t,e){super(t),m(this,"name","RuntimeError"),m(this,"stack"),this.stack=e}},An=t=>{const e=new Int16Array(t.length);for(let s=0;s<t.length;s++)e[s]=Math.max(-1,Math.min(1,t[s]))*32767;const r=new Uint8Array(e.buffer);let n="";for(let s=0;s<r.length;s+=32768)n+=String.fromCharCode(...r.subarray(s,s+32768));return btoa(n)},Wn=t=>{const e=atob(t),r=new Uint8Array(e.length);for(let s=0;s<e.length;s++)r[s]=e.charCodeAt(s);const n=new Int16Array(r.buffer,0,r.length>>1);return Float32Array.from(n,s=>s/32768)},Mn=8,En=20,Sn=class{constructor(t,e){this.proxy=t,this.reqId=e,m(this,"closed",!1),m(this,"pending",[]),m(this,"wakeUp",()=>{}),m(this,"sent",!1)}send(t){return d(this,null,function*(){if(!(yield this.proxy.wllamaAction("realtime_send",{_name:"rtsd_req",req_id:this.reqId,data_json:JSON.stringify(t)})).success)throw new _("Realtime session is closed","inference_error");this.sent=!0,this.wakeUp()})}appendAudio(t){return d(this,null,function*(){yield this.send({type:"input_audio_buffer.append",audio:An(t)})})}events(){return Se(this,null,function*(){let t=0;for(;this.pending.length>0||!this.closed;){if(this.pending.length>0){yield this.pending.shift();continue}const e=yield new Y(this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:this.reqId}));e.has_more||(this.closed=!0),this.sent&&(this.sent=!1,t=0),e.data_json?(t=0,this.pending.push(...JSON.parse(e.data_json))):++t>Mn&&(yield new Y(new Promise(r=>{const n=setTimeout(r,En);this.wakeUp=()=>{clearTimeout(n),r()}})))}})}close(){return d(this,null,function*(){this.closed||(this.closed=!0,this.pending=[],this.wakeUp(),yield this.proxy.wllamaAction("cancel",{_name:"cncl_req",req_id:this.reqId}))})}},xe=class le{constructor(e,r={}){m(this,"cacheManager"),m(this,"modelManager"),m(this,"compat",null),m(this,"proxy",null),m(this,"rpcWorkers",[]),m(this,"exitCount",0),m(this,"config"),m(this,"pathConfig"),m(this,"useMultiThread",!1),m(this,"nbThreads",1),m(this,"useEmbeddings",!1),m(this,"useRerank",!1),m(this,"loadedContextInfo",null),m(this,"seed"),m(this,"bosToken",-1),m(this,"eosToken",-1),m(this,"eotToken",-1),m(this,"eogTokens",new Set),m(this,"addBosToken",!1),m(this,"addEosToken",!1),m(this,"mediaMarker"),m(this,"chatTemplate"),m(this,"metadata"),m(this,"hasEncoder",!1),m(this,"decoderStartToken",-1),m(this,"chatTemplateKwargs",{});var n,s,a;if(Xt(),!e)throw new _("AssetsPathConfig is required");this.pathConfig=e,this.config=r,this.cacheManager=(n=r.cacheManager)!=null?n:new gt,this.modelManager=(a=r.modelManager)!=null?a:new wt({cacheManager:this.cacheManager,logger:(s=r.logger)!=null?s:console,parallelDownloads:r.parallelDownloads,allowOffline:r.allowOffline}),this.setCompat("default")}logger(){var e;return(e=this.config.logger)!=null?e:console}checkModelLoaded(){if(!this.isModelLoaded())throw new _("loadModel() is not yet called","model_not_loaded")}static getLibllamaVersion(){return pe}setCompat(e,r){this.compat=e==="default"?Ye:e}isModelLoaded(){return!!this.proxy&&!!this.metadata}getBOS(){return this.bosToken}getEOS(){return this.eosToken}getEOT(){return this.eotToken}isTokenEOG(e){return e===this.eosToken||e===this.eotToken||this.eogTokens.has(e)}getDecoderStartToken(){return this.decoderStartToken}getModelMetadata(){return this.checkModelLoaded(),this.metadata}isMultithread(){return this.checkModelLoaded(),this.useMultiThread}getNumThreads(){return this.checkModelLoaded(),this.useMultiThread?this.nbThreads:1}isEncoderDecoderArchitecture(){return this.checkModelLoaded(),this.hasEncoder}mustAddBosToken(){return this.checkModelLoaded(),this.addBosToken}mustAddEosToken(){return this.checkModelLoaded(),this.addEosToken}getChatTemplate(){var e;return this.checkModelLoaded(),(e=this.chatTemplate)!=null?e:null}isSupportWebGPU(){return qe()}loadModelFromUrl(e){return d(this,arguments,function*(r,n={}){var s;const a=ce(r)?{url:r}:r,o=((s=n.useCache)!=null?s:!0)?yield this.modelManager.getModelOrDownload(a,n):yield this.modelManager.downloadModel(a,n);return yield this.loadModel(o,n)})}loadModelFromHF(e){return d(this,arguments,function*(r,n={}){const s=yield fn(r);return yield this.loadModelFromUrl(s,n)})}loadModel(e){return d(this,arguments,function*(r,n={}){var s,a,l,o,i,c,f,p,w,h,u,M,k;let g;if(r instanceof Ee){const y=r;g=yield y.open();const R=y.draftUrl?y.files.findIndex(x=>x.metadata.originalURL===y.draftUrl):-1;if(R>=0){const[x]=g.splice(R,1);n=O(N({},n),{spec_draft_model:(s=n.spec_draft_model)!=null?s:x})}}else g=[...r];if(g.some(y=>y.size===0))throw new _("Input model (or splits) must be non-empty Blob or File","load_error");if(!this.pathConfig.default)throw new _('"default" is missing from pathConfig',"load_error");if(this.proxy)throw new _("Module is already initialized","load_error");const v=yield De(),I=Math.floor((navigator.hardwareConcurrency||1)/2),F=(a=n.n_threads)!=null?a:I;this.nbThreads=F,this.useMultiThread=v&&F>1;const L=((l=n.lora_adapters)!=null?l:[]).map(y=>N({},y)),J=L.flatMap(y=>y.blob?[y.blob]:[]);let D;try{D=yield Vt(g,n.spec_draft_model instanceof Blob?n.spec_draft_model:void 0,J)}catch(y){throw new _(y.message,"load_error")}let T=0;const $=[...L.map(y=>{var R;const x=y.blob?`/models/${D.loras[T++].name}`:y.path;if(!x)throw new _("A LoRA adapter needs a path or a blob","load_error");return{path:x,scale:(R=y.scale)!=null?R:1}}),...D.loras.slice(J.length).map(y=>({path:`/models/${y.name}`,scale:1}))],W=this.getWorkerResources();n.n_gpu_layers===0?W.noWebGPU=!0:fe()&&qe()&&(W.compat||ie())&&this.logger().warn("WebGPU on Firefox is slower than on other browsers, due to a Firefox bug (https://bugzilla.mozilla.org/show_bug.cgi?id=1870699). wllama works around most of it, see https://github.com/ngxson/wllama/issues/296");const C=this.pickRpcWorkers(n,W),z=n.rpc_workers===void 0?this.autoRpcMemMax(D.llm,W):void 0;this.proxy=new _e(W,this.useMultiThread?F:0,(o=this.config.suppressNativeLog)!=null?o:!1,this.logger());let S=(i=n.log_level)!=null?i:2;this.config.suppressNativeLog&&(S=9999);const P=this.proxy,j=[],U=()=>d(this,null,function*(){if(this.proxy===P)yield this.exit();else{yield P.wllamaExit();for(const y of j)yield y.wllamaExit()}});let E;try{const y=yield this.startRpcWorkers(C,W,j);yield P.moduleInit(D.all,y),this.logger().debug("Calling wllamaStart...");const R=yield P.wllamaStart();if(!R.success)throw new _(`Error while calling start function, result = ${R}`);if(yield this.checkWasmVersion(R.version),this.logger().debug("Loading model..."),E=yield P.wllamaAction("load",{_name:"load_req",log_level:S,use_mmap:!1,use_mlock:!1,n_gpu_layers:(c=n.n_gpu_layers)!=null?c:99999,token_embd_on_gpu:(f=n.token_embd_on_gpu)!=null?f:!0,moe_cpu:n.moe_cpu,moe_disk:n.moe_disk,moe_cache_mib:n.moe_cache_mib,rpc_mem_max:z,n_ctx:(p=n.n_ctx)!=null?p:1024,n_threads:this.useMultiThread?F:1,n_ctx_auto:!1,mmproj_path:D.mmproj?`/models/${dt}`:void 0,model_paths:D.llm.map(x=>`models/${x.name}`),embeddings:n.embeddings,offload_kqv:n.offload_kqv,n_batch:n.n_batch,n_ubatch:n.n_ubatch,n_ctx_checkpoints:n.n_ctx_checkpoints,checkpoint_min_step:n.checkpoint_min_step,pooling_type:n.pooling_type,rope_scaling_type:n.rope_scaling_type,rope_freq_base:n.rope_freq_base,rope_freq_scale:n.rope_freq_scale,yarn_ext_factor:n.yarn_ext_factor,yarn_attn_factor:n.yarn_attn_factor,yarn_beta_fast:n.yarn_beta_fast,yarn_beta_slow:n.yarn_beta_slow,yarn_orig_ctx:n.yarn_orig_ctx,cache_type_k:n.cache_type_k,cache_type_v:n.cache_type_v,n_parallel:(w=n.n_parallel)!=null?w:4,kv_unified:(h=n.kv_unified)!=null?h:!0,flash_attn:n.flash_attn,swa_full:n.swa_full,chat_template:n.chat_template,jinja:n.jinja,reasoning:n.reasoning,image_min_tokens:n.image_min_tokens,image_max_tokens:n.image_max_tokens,warmup:n.warmup,no_kv_offload:n.no_kv_offload,mmproj_offload:n.mmproj_offload,cont_batching:n.cont_batching,n_keep:n.n_keep,ctx_shift:n.ctx_shift,cache_idle_slots:n.cache_idle_slots,n_cache_reuse:n.n_cache_reuse,lora_paths:$.length?$.map(x=>x.path):void 0,lora_scales:$.length?$.map(x=>{var V;return(V=x.scale)!=null?V:1}):void 0,lora_init_without_apply:n.lora_init_without_apply,spec_draft_model:D.draft?`/models/${ut}`:n.spec_draft_model,spec_draft_ngl:n.spec_draft_ngl,spec_draft_n_max:n.spec_draft_n_max,spec_draft_n_min:n.spec_draft_n_min,spec_draft_p_min:n.spec_draft_p_min,spec_draft_threads:n.spec_draft_threads,spec_draft_threads_batch:n.spec_draft_threads_batch,spec_type:(M=n.spec_type)!=null?M:(u=D.draft)==null?void 0:u.spec_type,spec_ngram_simple_size_n:n.spec_ngram_simple_size_n,spec_ngram_simple_size_m:n.spec_ngram_simple_size_m,spec_ngram_simple_min_hits:n.spec_ngram_simple_min_hits,spec_ngram_mod_n_min:n.spec_ngram_mod_n_min,spec_ngram_mod_n_max:n.spec_ngram_mod_n_max,spec_ngram_mod_n_match:n.spec_ngram_mod_n_match,kv_overrides_keys:n.kv_overrides?Object.keys(n.kv_overrides):void 0,kv_overrides_vals:n.kv_overrides?Object.values(n.kv_overrides):void 0,reasoning_budget_tokens:n.reasoning_budget_tokens,reasoning_budget_message:n.reasoning_budget_message,reasoning_format:n.reasoning_format,skip_chat_parsing:n.skip_chat_parsing,prefill_assistant:n.prefill_assistant}),!E.success&&!E.n_rpc_workers)throw new _("Failed to load model","load_error");if(!E.success&&!this.useMultiThread)throw new _(le.RPC_NEEDS_MULTI_THREAD,"load_error")}catch(y){throw yield U(),y}if(!E.success){this.logger().debug(`The model does not fit in one wasm instance, using ${E.n_rpc_workers} rpc workers`);const y=this.exitCount;if(yield U(),this.exitCount!==y+1)throw new _("exit() was called while the model was loading","load_error");return yield this.loadModel(g,O(N({},n),{rpc_workers:E.n_rpc_workers}))}const b=O(N({},E),{metadata:{}});for(let y=0;y<E.metadata_key.length;y++)b.metadata[E.metadata_key[y]]=E.metadata_val[y];this.seed=n.seed,this.bosToken=b.token_bos,this.eosToken=b.token_eos,this.eotToken=b.token_eot,this.useEmbeddings=!!n.embeddings,this.useRerank=n.pooling_type=="rank",this.metadata={hparams:{nVocab:b.n_vocab,nCtxTrain:b.n_ctx_train,nEmbd:b.n_embd,nLayer:b.n_layer},meta:b.metadata},this.hasEncoder=!!b.has_encoder,this.decoderStartToken=b.token_decoder_start,this.addBosToken=b.add_bos_token,this.addEosToken=b.add_eos_token,this.chatTemplate=b.metadata["tokenizer.chat_template"],this.loadedContextInfo=b,this.eogTokens=new Set(b.list_tokens_eog),this.mediaMarker=b.media_marker,this.chatTemplateKwargs=(k=n.default_template_kwargs)!=null?k:{},this.logger().debug({loadedCtxInfo:b})})}getLoadedContextInfo(){if(this.checkModelLoaded(),!this.loadedContextInfo)throw new _("Loaded context info is not available");return N({},this.loadedContextInfo)}createEmbedding(e){return d(this,null,function*(){if(this.checkModelLoaded(),!this.useEmbeddings)throw new _("Embeddings is not enabled. Please set it via LoadModelParams.embeddings");if(e.embd_normalize!==void 0&&(!Number.isInteger(e.embd_normalize)||e.embd_normalize<-1))throw new _("embd_normalize must be an integer >= -1","inference_error");const{input:r,files:n}=this.prepareEmbeddingInput(e.input),s=yield this.proxy.wllamaAction("embedding",{_name:"embd_req",data_json:JSON.stringify(O(N({},e),{input:r})),files:n.map(a=>new Uint8Array(a))});if(!s.success)throw new _(s.message||"Model failed to start inference","inference_error");return yield this.getResponse(e,!1,s.req_id)})}createRerank(e){return d(this,null,function*(){var r,n;if(this.checkModelLoaded(),!this.useEmbeddings||!this.useRerank)throw new _("Rerank is not enabled. Please set it via LoadModelParams: embeddings = true and pooling_type = rank");const s=(r=e.top_n)!=null?r:e.documents.length;let a=0;const l=[];for(let o=0;o<e.documents.length;o++){const i=yield this.proxy.wllamaAction("rerank",{_name:"rrnk_req",data_json:JSON.stringify({query:e.query,document:e.documents[o]})});if(!i.success)throw new _("Model failed to start reranking","inference_error");const{score:c,tokens_evaluated:f}=yield this.getSingleResult(i.req_id,"reranking");a+=f,l.push({index:o,score:c})}return l.sort((o,i)=>i.score-o.score),{model:(n=this.getModelMetadata().meta["general.name"])!=null?n:"",object:"list",usage:{prompt_tokens:a,total_tokens:a},results:l.slice(0,s).map(({index:o,score:i})=>({index:o,relevance_score:i}))}})}createSystemOne(e){return d(this,null,function*(){this.checkModelLoaded();const r=yield this.proxy.wllamaAction("systemone",{_name:"sys1_req",data_json:JSON.stringify(e)});if(!r.success)throw new _("Model failed to start systemone","inference_error");return yield this.getSingleResult(r.req_id,"systemone")})}createSpeech(e){return d(this,null,function*(){this.checkModelLoaded();const r=this.getSpeechChunks(e,this.proxy);if(e.stream)return r;try{for(var n=et(r),s,a,l;s=!(a=yield n.next()).done;s=!1){const o=a.value;if(o.final)return{audio:o.audio,sample_rate:o.sample_rate}}}catch(o){l=[o]}finally{try{s&&(a=n.return)&&(yield a.call(n))}finally{if(l)throw l[0]}}throw new _("No speech result received","inference_error")})}createTranscription(e){return d(this,null,function*(){if(this.checkModelLoaded(),!this.supportInputModality("audio"))throw new _("Audio input is not supported by the loaded model","inference_error");if(e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(O(N({},e),{stream:!1}))})}createRealtimeSession(){return d(this,arguments,function*(e={}){this.checkModelLoaded();const r=this.seed!==void 0?{seed:this.seed}:{},n=yield this.proxy.wllamaAction("realtime_start",{_name:"rtst_req",data_json:JSON.stringify(N(N({},r),e))});if(!n.success)throw new _(n.message||"Model failed to start realtime session","inference_error");return new Sn(this.proxy,n.req_id)})}createChatCompletion(e){return d(this,null,function*(){var r;if(Object.keys(this.chatTemplateKwargs).length>0&&(e=O(N({},e),{chat_template_kwargs:N(N({},this.chatTemplateKwargs),(r=e.chat_template_kwargs)!=null?r:{})})),e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(O(N({},e),{stream:!1}))})}createCompletion(e){return d(this,null,function*(){if(e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(O(N({},e),{stream:!1}))})}createCompletionImpl(e){return d(this,null,function*(){this.checkModelLoaded();const r=!!e.stream,n=!!e.messages,s=!!e.file,a={};this.seed!==void 0&&(a.seed=this.seed);let l=[];if(s){const i=e,{file:c}=i,f=Pe(i,["file"]);l=[c];const p={};for(const w of["stream","max_tokens","temperature"])f[w]!==void 0&&(p[w]=String(f[w]));e=N(N({},f),p)}if(n){const i=this.prepareMultimodalInput(e);e=i.params,l=i.files}const o=yield this.proxy.wllamaAction("completion",{_name:"cmpl_req",is_chat:n,is_asr:s,data_json:JSON.stringify(N(N({},e),a)),files:l.map(i=>new Uint8Array(i))});if(!o.success)throw new _("Model failed to start inference","inference_error");return yield this.getResponse(e,r,o.req_id)})}createCompletionGenerator(e){return new Promise(r=>{const n=tn(s=>{this.createCompletionImpl(O(N({},e),{onData:a=>s(a)})).then(()=>s(void 0,!0)).catch(a=>s(void 0,!1,a))});r(n())})}supportInputModality(e){if(this.checkModelLoaded(),e==="image")return!!this.loadedContextInfo.has_image_input;if(e==="audio")return!!this.loadedContextInfo.has_audio_input;if(e==="video")return!!this.loadedContextInfo.has_video_input;throw new _("Unsupported modality: "+e,"unknown_error")}saveSlotState(e=0){return d(this,null,function*(){this.checkModelLoaded();const r=yield this.proxy.wllamaAction("slot_save",{_name:"slsv_req",id_slot:e});if(!r.success)throw new _(r.message||"Failed to save slot state","inference_error");return r.data})}restoreSlotState(e,r=0){return d(this,null,function*(){this.checkModelLoaded();const n=yield this.proxy.wllamaAction("slot_restore",{_name:"slrs_req",id_slot:r,data:e});if(!n.success)throw new _(n.message||"Failed to restore slot state","inference_error");return n.n_tokens})}tokenize(e){return d(this,arguments,function*(r,n={}){var s,a,l;this.checkModelLoaded();const o=yield this.proxy.wllamaAction("tokenize",{_name:"tokn_req",data_json:JSON.stringify({content:r,add_special:(s=n.addSpecial)!=null?s:!1,parse_special:(a=n.parseSpecial)!=null?a:!0,with_pieces:(l=n.withPieces)!=null?l:!1})});return JSON.parse(o.data_json).tokens})}detokenize(e){return d(this,null,function*(){this.checkModelLoaded();const r=yield this.proxy.wllamaAction("detokenize",{_name:"dtkn_req",data_json:JSON.stringify({tokens:e})});return JSON.parse(r.data_json).content})}exit(){return d(this,null,function*(){this.exitCount++;const e=this.proxy,r=this.rpcWorkers;this.proxy=null,this.rpcWorkers=[],yield e==null?void 0:e.wllamaExit();for(const n of r)yield n.wllamaExit()})}pickRpcWorkers(e,r){if(e.rpc_workers!==void 0){const n=e.rpc_workers;if(!Number.isInteger(n)||n<0||n>Oe)throw new _(`rpc_workers must be an integer from 0 to ${Oe}`,"load_error");if(e.rpc_workers>0&&!this.useMultiThread)throw new _("rpc_workers needs multi-thread, see the Cross-Origin headers in README","load_error");if(e.rpc_workers>0&&!Ae(r.compat))throw new _(le.RPC_NEEDS_ASYNC_READ,"load_error");return e.rpc_workers}return 0}autoRpcMemMax(e,r){const n=e.reduce((s,a)=>s+a.blob.size,0);if(!(n<me.autoMinSize)){if(!Ae(r.compat)){if(n>=tt.maxFileSize)throw new _(le.RPC_NEEDS_ASYNC_READ,"load_error");return}return this.useMultiThread?me.mainMemMax:me.singleThreadMemMax}}startRpcWorkers(e,r,n){return d(this,null,function*(){var s;if(e<=0)return;const a=16*1024*1024,l=64,o=this.useMultiThread?this.nbThreads:0,i=[];for(let f=0;f<e;f++){const p=5001+f,w=new SharedArrayBuffer(l+2*a),h=new _e(O(N({},r),{noWebGPU:!0}),o,(s=this.config.suppressNativeLog)!=null?s:!1,this.logger());this.rpcWorkers.push(h),n.push(h),yield h.moduleInit([],{env:{},channels:[{port:p,sab:w,role:"server"}]}),yield h.rpcServe(p,Math.max(o,1)),i.push({port:p,sab:w,role:"client"})}return{env:{WLLAMA_RPC_SERVERS:i.map(f=>`127.0.0.1:${f.port}`).join(",")},channels:i}})}testBackendOps(){return d(this,arguments,function*(e=[]){var r;if(!this.pathConfig.default)throw new _('"default" is missing from pathConfig',"load_error");if(!(yield De()))throw new _("Multi-threading is required to run backend ops tests, but it is not supported in the current environment.");const n=new _e(this.getWorkerResources(),0,(r=this.config.suppressNativeLog)!=null?r:!1,this.logger());try{yield n.moduleInit([]);const s=yield n.wllamaStart();if(!s.success)throw new _(`Error while calling start function, result = ${s}`);const a=yield n.wllamaAction("test_backend_ops",{_name:"tbop_req",args:["test-backend-ops",...e]});return{retcode:a.retcode,success:a.success}}finally{yield n.wllamaExit()}})}_getDebugInfo(){return d(this,null,function*(){return this.checkModelLoaded(),yield this.proxy.wllamaDebug()})}jsonDecode(e){try{return JSON.parse(e)}catch{throw this.logger().error("Failed to parse JSON:",e),new _("Failed to parse model output","inference_error")}}replaceMedia(e,r){return e.map(n=>{if(n.type==="text")return n;if(!this.mediaMarker)throw new _("Media marker is undefined","inference_error");return r.push(n.data),{type:"text",text:this.mediaMarker}})}prepareMultimodalInput(e){const r=e.messages,n=[],s=[];for(const a of r)Array.isArray(a.content)?n.push(O(N({},a),{content:this.replaceMedia(a.content,s)})):n.push(a);return{params:O(N({},e),{messages:n}),files:s}}prepareEmbeddingInput(e){const r=[],n=o=>typeof o=="object"&&o!==null&&"type"in o&&(o.type==="text"||o.type==="image"),s=o=>Array.isArray(o)&&o.length>0&&o.every(n),a=o=>{if(o.some(c=>c.type==="text"&&typeof c.text!="string"))throw new _('Text input must contain a string in "text"',"inference_error");const i=this.replaceMedia(o,r).map(c=>c.text).join("");if(i.length===0)throw new _("Input content cannot be empty","inference_error");return i};let l=e;if(s(e)?l=a(e):Array.isArray(e)&&e.length>0&&e.every(s)&&(l=e.map(a)),r.length>0&&!this.supportInputModality("image"))throw new _("Image input is not supported by the loaded model","inference_error");return{input:l,files:r}}cancelRequest(e){return d(this,null,function*(){try{yield this.proxy.wllamaAction("cancel",{_name:"cncl_req",req_id:e})}catch(r){this.logger().warn("Failed to cancel request",e,r)}})}getSpeechChunks(e,r){return Se(this,null,function*(){const n=e,{speaker_ref:s,abortSignal:a}=n,l=Pe(n,["speaker_ref","abortSignal"]);if(a!=null&&a.aborted)throw new ae;if(this.proxy!==r)throw new _("The model of this speech stream is not loaded anymore","inference_error");const o=this.seed!==void 0?{seed:this.seed}:{},i=yield new Y(r.wllamaAction("tts",{_name:"tts__req",data_json:JSON.stringify(N(N({},o),l)),files:s?[new Uint8Array(s)]:[]}));if(!i.success)throw new _(i.message||"Model failed to start speech generation","inference_error");const c=i.req_id,f=()=>d(this,null,function*(){this.proxy===r&&(yield this.cancelRequest(c))}),p=()=>void f();a==null||a.addEventListener("abort",p,{once:!0});let w=!1;try{for(;;){if(a!=null&&a.aborted)throw new ae;const h=yield new Y(r.wllamaAction("get_result",{_name:"gres_req",req_id:c}));if(a!=null&&a.aborted)throw new ae;if(w=!h.has_more,h.data_json){const u=this.jsonDecode(h.data_json);if(h.is_error)throw new _(u.message||"Unknown speech error","inference_error");yield{audio:h.data_raw.slice().buffer,sample_rate:u.sample_rate,final:u.final}}if(w)return}}finally{a==null||a.removeEventListener("abort",p),w||(yield new Y(f()))}})}getSingleResult(e,r){return d(this,null,function*(){let n=!1;try{for(;;){const s=yield this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:e}),a=s.data_json;if(a&&a.length>0){if(s.is_error){const l=this.jsonDecode(a);throw new _(l.message||`Unknown ${r} error`,"inference_error")}return n=!0,this.jsonDecode(a)}if(!s.has_more){n=!0;break}}throw new _(`No ${r} result received`,"inference_error")}finally{n||(yield this.cancelRequest(e))}})}getResponse(e,r,n){return d(this,null,function*(){var s,a;let l=null,o=!1;try{for(;;){if((s=e.abortSignal)!=null&&s.aborted)throw new ae;const i=yield this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:n}),c=i.data_json;if(!c||c.length===0){if(i.has_more)continue;o=!0;break}if(c=="null")continue;let f=this.jsonDecode(c);if(l=f,i.is_error)throw this.logger().error("Model returned an error:",f),new _(f.message||"Unknown inference error","inference_error");if(r){Array.isArray(f)||(f=[f]);for(const p of f)(a=e.onData)==null||a.call(e,p),l=p}if(!i.has_more){o=!0;break}}}finally{o||(yield this.cancelRequest(n))}return l})}checkWasmVersion(e){return d(this,null,function*(){const r=s=>s==null?void 0:s.split("-").pop();if(r(e)===r(pe))return;const n=`wasm file version (${e??"unknown"}) does not match the expected version (${pe})`;if(this.config.skipVersionCheck){this.logger().warn(n);return}throw yield this.exit(),new _(`${n}. Use the wasm file from the same release, or set skipVersionCheck to ignore this error`,"version_mismatch")})}getWorkerResources(){const e={wasmPath:Ie(this.pathConfig.default),compat:!1};return(fe()?!ht():nn())&&(this.compat?(this.compat.wasm===Ye.wasm&&(this.logger().warn("Compatibility mode is activated, using resources from CDN. To use local resources, please refer to @wllama/wllama-compat package."),this.logger().warn("IMPORTANT: Performance will be significantly degraded in compatibility mode.")),e.wasmPath=Ie(this.compat.wasm),e.jsPath=this.compat.worker,e.compat=!0):this.logger().warn("Not using compat mode, the browser does not support JSPI or wasm relaxed SIMD: WebGPU and models over 4GB are disabled")),fe()&&!ie()&&this.logger().warn('This version of Firefox does not support JSPI, WebGPU and models over 4GB are disabled. Consider updating it, or enabling "javascript.options.wasm_js_promise_integration" in "about:config".'),e}};m(xe,"RPC_NEEDS_ASYNC_READ","The model does not fit in one wasm instance (4GB): rpc workers need a browser with JSPI, or the compat build (see setCompat)");m(xe,"RPC_NEEDS_MULTI_THREAD","The model does not fit in one wasm instance (4GB): the single-thread build does not support more than that. Bigger models need multi-thread (see the Cross-Origin headers in README, and n_threads > 1)");var zn=xe,Rn=2,xn=32,Cn=512,Pn=4,Tn=.9,Un=3e4,In=[87,76,86,70],Fn=1,Ke=24,Ln=(t,e,r)=>{const n=Math.min(Math.max(Math.floor(t*e),Pn),Math.floor(r));return Array.from({length:n},(s,a)=>a*t/n)},bt=(t,e)=>new Promise((r,n)=>{const s=()=>{clearTimeout(o),t.removeEventListener(e,a),t.removeEventListener("error",l)},a=()=>{s(),r()},l=()=>{var i;s();const c=((i=t.error)==null?void 0:i.message)||"unknown error";n(new _(`Cannot read video: ${c}`,"inference_error"))},o=setTimeout(()=>{s(),n(new _(`Timeout on video event: ${e}`,"inference_error"))},Un);t.addEventListener(e,a),t.addEventListener("error",l)}),Qe=(t,e)=>{const r=bt(t,"seeked");return t.currentTime=e,r},Dn=t=>new Promise((e,r)=>{t.toBlob(n=>n?e(n):r(new _("Cannot encode video frame","inference_error")),"image/jpeg",Tn)}),vt=(t,e,r)=>d(void 0,null,function*(){var n,s,a;const l=(n=e.fps)!=null?n:Rn,o=(s=e.maxFrames)!=null?s:xn,i=(a=e.maxEdge)!=null?a:Cn;if(!(l>0)||!(o>=1)||!(i>=1))throw new _("fps, maxFrames and maxEdge must be positive","inference_error");if(typeof document>"u")throw new _("Video sampling needs the DOM, it cannot run in a web worker","inference_error");const c=document.createElement("video");c.muted=!0,c.playsInline=!0,c.preload="auto";const f=typeof t=="string";f&&(c.crossOrigin="anonymous");const p=f?t:URL.createObjectURL(t);try{const w=bt(c,"loadeddata");if(c.src=p,yield w,!c.videoWidth||!c.videoHeight)throw new _("File has no video track","inference_error");if(Number.isFinite(c.duration)||(yield Qe(c,Number.MAX_SAFE_INTEGER)),!Number.isFinite(c.duration)||c.duration<=0)throw new _("Cannot get video duration","inference_error");const h=Math.min(1,i/Math.max(c.videoWidth,c.videoHeight)),u=document.createElement("canvas");u.width=Math.max(1,Math.round(c.videoWidth*h)),u.height=Math.max(1,Math.round(c.videoHeight*h));const M=u.getContext("2d",{willReadFrequently:!0});if(!M)throw new _("Cannot create 2D canvas","inference_error");const k=c.duration,g=Ln(k,l,o);for(let v=0;v<g.length;v++)yield Qe(c,g[v]),M.clearRect(0,0,u.width,u.height),M.drawImage(c,0,0,u.width,u.height),yield r({ctx:M,time:g[v],index:v,count:g.length,fps:g.length/k})}finally{c.removeAttribute("src"),c.load(),f||URL.revokeObjectURL(p)}}),qn=(t,...e)=>d(void 0,[t,...e],function*(r,n={}){const s=[];return yield vt(r,n,a=>d(void 0,[a],function*({ctx:l,time:o}){const i=yield Dn(l.canvas);s.push({time:o,data:yield i.arrayBuffer()})})),s}),jn=(t,...e)=>d(void 0,[t,...e],function*(r,n={}){let s=new Uint8Array(0);return yield vt(r,n,({ctx:a,index:l,count:o,fps:i})=>{const{width:c,height:f}=a.canvas,p=c*f*3;if(l===0){s=new Uint8Array(Ke+o*p),s.set(In);const u=new DataView(s.buffer);u.setUint32(4,Fn,!0),u.setUint32(8,c,!0),u.setUint32(12,f,!0),u.setUint32(16,o,!0),u.setFloat32(20,i,!0)}const w=a.getImageData(0,0,c,f).data;let h=Ke+l*p;for(let u=0;u<w.length;u+=4)s[h++]=w[u],s[h++]=w[u+1],s[h++]=w[u+2]}),s.buffer}),Gn=(t,...e)=>d(void 0,[t,...e],function*(r,n={}){return(yield qn(r,n)).flatMap(({time:a,data:l})=>[{type:"text",text:`<${a.toFixed(1)} seconds>`},{type:"image",data:l}])});export{bn as CacheManager,ye as DOWNLOAD_CONFIG,Nn as LogLevel,On as LoggerWithoutDebug,Ee as Model,wt as ModelManager,kn as ModelValidationStatus,yn as POLYFILL_ETAG,zn as Wllama,ae as WllamaAbortError,_ as WllamaError,Sn as WllamaRealtimeSession,Ve as WllamaRuntimeError,Wn as decodeRealtimeAudio,An as encodeRealtimeAudio,mn as getHFFileSHA256,fn as getHFModelSource,Ln as getVideoSampleTimes,en as isValidGgufFile,jn as sampleVideo,qn as sampleVideoFrames,Gn as videoToMessageContent};

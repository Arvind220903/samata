package com.example.demo.service;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.demo.entity.CommentEntity;
import com.example.demo.entity.PostEntity;
import com.example.demo.entity.TagsEntity;
import com.example.demo.entity.UserEntity;
import com.example.demo.repository.TagsRepo;
import com.example.demo.repository.UserRepo;

@Service
public class TagsServiceImpl implements TagsService {
	@Autowired
	TagsRepo tagRepo;

	@Autowired
	UserRepo userRepo;

	@Override
	public List<TagsEntity> tags(String t) {
		return tagRepo.getAllTags(t);
	}

	@Override
	@Transactional
	public void refresh() {
		int pageSize = 100;
		int pageNumber = 0;
		Page<TagsEntity> page;
		
		do {
			page = tagRepo.findAll(PageRequest.of(pageNumber, pageSize));
			for (TagsEntity t : page.getContent()) {
				boolean flag = true;
				LocalDateTime curr = LocalDateTime.now();
				List<PostEntity> q = t.getRecentPosts();
				if (q != null) {
					while (q.size() > 0 && flag) {
						PostEntity post = q.get(0);
						LocalDateTime postTime = post.getCreatedAt();
						long daydiff = ChronoUnit.HOURS.between(postTime, curr);
						if (daydiff >= 24) {
							q.remove(0);
						} else {
							flag = false;
						}
					}
					t.setRecentPosts(q);
					t.setRecentUse(q.size());
					tagRepo.save(t);
				}
			}
			pageNumber++;
		} while (page.hasNext());
	}

	@Override
	public List<TagsEntity> getTrending(int pageNumber,int pageSize) {
		Pageable p=PageRequest.of(pageNumber,pageSize,Sort.by(Sort.Direction.DESC,"recentUse"));
		Page<TagsEntity> tag = tagRepo.findAll(p);
		List<TagsEntity> tags=new ArrayList<>();
		for(TagsEntity t:tag) {
			if(t.getRecentUse()>0)tags.add(t);
		}
		
		return tags;
	}

	@Override
	public List<PostEntity> getPostsByTag(String tag) {
		int i = 0;
		while(i<tag.length() && tag.charAt(i)=='#')i++;
		tag=tag.substring(i);
		TagsEntity tags = tagRepo.findFirstByTags(tag);
		if (tags != null && tags.getPosts() != null) {
			List<PostEntity> posts = tags.getPosts();
			Collections.sort(posts, (a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()));

			Set<Integer> userIds = new HashSet<>();
			for (PostEntity p : posts) {
				if (p.getUser() != null) {
					userIds.add(p.getUser());
				}
				if (p.getComments() != null) {
					for (CommentEntity c : p.getComments()) {
						if (c.getUserId() != null) {
							userIds.add(c.getUserId());
						}
					}
				}
			}

			if (!userIds.isEmpty()) {
				List<UserEntity> users = userRepo.findAllById(userIds);
				Map<Integer, UserEntity> userMap = new HashMap<>();
				for (UserEntity u : users) {
					userMap.put(u.getUserId(), u);
				}

				for (PostEntity p : posts) {
					UserEntity author = userMap.get(p.getUser());
					if (author != null) {
						if (p.getUserName() == null) {
							p.setUserName(author.getUserName());
						}
						p.setUserProfile(author.getUserProfile());
					}
					if (p.getComments() != null) {
						for (CommentEntity c : p.getComments()) {
							UserEntity commenter = userMap.get(c.getUserId());
							if (commenter != null) {
								c.setUserProfile(commenter.getUserProfile());
							}
						}
					}
				}
			}

			return posts;
		}
		return Collections.emptyList();
	}

}

package com.example.demo.controller;

import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;

import com.example.demo.entity.UserEntity;
import com.example.demo.jwt.JwtService;
import com.example.demo.service.UserService;
import com.example.demo.repository.UserRepo;

@RestController
@RequestMapping("/auth")
public class AuthController {
	@Autowired
	private UserService userService;
	@Autowired
	private JwtService jwt;
	@Autowired
	private UserRepo userRepo;
	
	private final RestTemplate restTemplate = new RestTemplate();

	@Value("${spring.security.oauth2.client.registration.google.client-id}")
	private String googleClientId;

	@PostMapping("/google")
	public ResponseEntity<?> google(@RequestBody Map<String,String> map) {
		String idStringtoken = map.get("token");
		try {
			// Call Google's secure token verification API
			String url = "https://oauth2.googleapis.com/tokeninfo?id_token=" + idStringtoken;
			Map<String, Object> payload = restTemplate.getForObject(url, Map.class);
			
			if (payload != null && payload.containsKey("email")) {
				// Validate that the token was intended for our frontend client ID
				String aud = (String) payload.get("aud");
				if (!googleClientId.equals(aud)) {
					return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid Token Audience");
				}

				String email = (String) payload.get("email");
				String username = (String) payload.get("name");
				String profile=(String)payload.get("profile");

				if (userService.checkUser(email)) {
					return ResponseEntity.ok(Map.of("token", jwt.generateKey(email)));
				} else {
					UserEntity user = new UserEntity();
					user.setUserEmail(email);
					user.setUserProfile(profile);
					
					// Auto-resolve username conflicts
					String baseUsername = username;
					if (baseUsername == null || baseUsername.trim().isEmpty()) {
						baseUsername = email.split("@")[0];
					}
					String uniqueUsername = baseUsername;
					while (userRepo.findByUserName(uniqueUsername) != null) {
						uniqueUsername = baseUsername + (int)(Math.random() * 10000);
					}
					
					user.setUserName(uniqueUsername);
					user.setPassword("abs");
					userService.register(user);
					return ResponseEntity.ok(Map.of("token", jwt.generateKey(email)));
				}
			}
		} catch (Exception e) {
			return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("Google token validation failed: " + e.getMessage());
		}
		return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid Google Token");
	}
}
